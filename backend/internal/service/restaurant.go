package service

import (
	"context"
	"errors"
	"fmt"
	"mime/multipart"
	"strings"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

const (
	RestaurantStatusPending   = "pending"
	RestaurantStatusApproved  = "approved"
	RestaurantStatusRejected  = "rejected"
	RestaurantStatusSuspended = "suspended"
)

func canManage(a *Actor, r *models.Restaurant, primaryRestaurantID uuid.UUID) bool {
	return a != nil && (a.IsAdmin || (r.OwnerID == a.UserID && r.ID == primaryRestaurantID))
}

type RestaurantService struct {
	repo *repository.RestaurantRepository
	// users/roles resolve the owner when an admin creates a restaurant
	// for a chosen owner.
	users UserRepo
	roles RoleRepo
	// uploader is nil when Cloudinary is not configured; image upload
	// endpoints then answer 503 instead of failing at startup.
	uploader *CloudinaryUploader
}

func NewRestaurantService(repo *repository.RestaurantRepository, uploader *CloudinaryUploader, users UserRepo, roles RoleRepo) *RestaurantService {
	return &RestaurantService{repo: repo, uploader: uploader, users: users, roles: roles}
}

func (s *RestaurantService) get(ctx context.Context, id uuid.UUID) (*models.Restaurant, error) {
	r, err := s.repo.FindByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return r, nil
}

func (s *RestaurantService) canManage(ctx context.Context, actor *Actor, r *models.Restaurant) (bool, error) {
	if actor == nil {
		return false, nil
	}
	if actor.IsAdmin {
		return true, nil
	}
	if r.OwnerID != actor.UserID {
		return false, nil
	}
	primary, err := s.repo.FindPrimaryByOwner(ctx, actor.UserID)
	if err != nil {
		return false, mapRepoErr(err)
	}
	return canManage(actor, r, primary.ID), nil
}

func (s *RestaurantService) Create(ctx context.Context, actor Actor, req dto.CreateRestaurantRequest) (*models.Restaurant, error) {
	ownerID, err := s.resolveCreateOwner(ctx, actor, req.OwnerID)
	if err != nil {
		return nil, err
	}

	// One restaurant per owner: the check runs against the effective
	// owner, so an admin cannot give a second restaurant to an owner
	// who already has one.
	_, err = s.repo.FindPrimaryByOwner(ctx, ownerID)
	if err == nil {
		return nil, fmt.Errorf("%w: a restaurant account can only have one restaurant", ErrConflict)
	}
	if !errors.Is(err, repository.ErrNotFound) {
		return nil, mapRepoErr(err)
	}

	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, fmt.Errorf("%w: name is required", ErrInvalidInput)
	}
	r := &models.Restaurant{
		OwnerID:        ownerID,
		Name:           name,
		Description:    req.Description,
		LogoURL:        req.LogoURL,
		CoverImageURL:  req.CoverImageURL,
		Phone:          strings.TrimSpace(req.Phone),
		Email:          req.Email,
		Status:         RestaurantStatusPending,
		City:           strings.TrimSpace(req.City),
		Area:           strings.TrimSpace(req.Area),
		Street:         strings.TrimSpace(req.Street),
		BuildingNumber: req.BuildingNumber,
		Latitude:       req.Latitude,
		Longitude:      req.Longitude,
	}
	if err := s.repo.Create(ctx, r, req.CategoryIDs); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, r.ID)
}

// resolveCreateOwner decides whose restaurant is being created. An admin
// may create one for a chosen owner, or for themself when no owner is
// given (today's behavior). A restaurant owner may only pass their own id
// (or omit it); anyone else's id is a 403.
func (s *RestaurantService) resolveCreateOwner(ctx context.Context, actor Actor, ownerID *uuid.UUID) (uuid.UUID, error) {
	if ownerID == nil {
		return actor.UserID, nil
	}
	if !actor.IsAdmin {
		if *ownerID != actor.UserID {
			return uuid.Nil, ErrForbidden
		}
		return actor.UserID, nil
	}
	owner, err := s.users.FindByID(ctx, *ownerID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return uuid.Nil, ErrNotFound
		}
		return uuid.Nil, err
	}
	role, err := s.roles.FindByID(ctx, owner.RoleID)
	if err != nil {
		return uuid.Nil, err
	}
	if role.Name != "restaurant_owner" {
		return uuid.Nil, fmt.Errorf("%w: owner_id must belong to a restaurant owner", ErrInvalidInput)
	}
	return owner.ID, nil
}

func (s *RestaurantService) GetByID(ctx context.Context, id uuid.UUID, actor *Actor) (*models.Restaurant, bool, error) {
	r, err := s.get(ctx, id)
	if err != nil {
		return nil, false, err
	}
	manage, err := s.canManage(ctx, actor, r)
	if err != nil {
		return nil, false, err
	}
	if !manage && r.Status != RestaurantStatusApproved {
		return nil, false, ErrNotFound
	}
	return r, manage, nil
}

func (s *RestaurantService) List(ctx context.Context, q dto.RestaurantListQuery, actor *Actor) ([]models.Restaurant, int64, error) {
	offset, limit := q.Offset(), q.PageSize
	if q.All {
		offset, limit = 0, 0
	}

	f := repository.RestaurantFilter{
		City: q.City, Area: q.Area, Query: q.Q, IsOpen: q.IsOpen,
		Offset: offset, Limit: limit,
	}
	if q.CategoryID != "" {
		id, err := uuid.Parse(q.CategoryID)
		if err != nil {
			return nil, 0, fmt.Errorf("%w: category_id must be a UUID", ErrInvalidInput)
		}
		f.CategoryID = &id
	}
	if actor != nil && actor.IsAdmin {
		f.Status = q.Status
	} else {
		f.Status = RestaurantStatusApproved
	}
	items, total, err := s.repo.List(ctx, f)
	return items, total, mapRepoErr(err)
}

func (s *RestaurantService) ListMine(ctx context.Context, actor Actor, p dto.Pagination) ([]models.Restaurant, int64, error) {
	primary, err := s.repo.FindPrimaryByOwner(ctx, actor.UserID)
	if errors.Is(err, repository.ErrNotFound) {
		return []models.Restaurant{}, 0, nil
	}
	if err != nil {
		return nil, 0, mapRepoErr(err)
	}
	if p.Page > 1 {
		return []models.Restaurant{}, 1, nil
	}
	return []models.Restaurant{*primary}, 1, nil
}

func (s *RestaurantService) Update(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateRestaurantRequest) (*models.Restaurant, error) {
	r, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	manage, err := s.canManage(ctx, &actor, r)
	if err != nil {
		return nil, err
	}
	if !manage {
		return nil, ErrForbidden
	}
	setTrimmed := func(dst *string, src *string) {
		if src != nil {
			if trimmed := strings.TrimSpace(*src); trimmed != "" {
				*dst = trimmed
			}
		}
	}
	setTrimmed(&r.Name, req.Name)
	setTrimmed(&r.Phone, req.Phone)
	setTrimmed(&r.City, req.City)
	setTrimmed(&r.Area, req.Area)
	setTrimmed(&r.Street, req.Street)
	if req.Description != nil {
		r.Description = req.Description
	}
	if req.LogoURL != nil {
		r.LogoURL = req.LogoURL
	}
	if req.CoverImageURL != nil {
		r.CoverImageURL = req.CoverImageURL
	}
	if req.Email != nil {
		r.Email = req.Email
	}
	if req.BuildingNumber != nil {
		r.BuildingNumber = req.BuildingNumber
	}
	if req.Latitude != nil {
		r.Latitude = req.Latitude
	}
	if req.Longitude != nil {
		r.Longitude = req.Longitude
	}
	if err := s.repo.Update(ctx, r, req.CategoryIDs); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

func (s *RestaurantService) SetOpen(ctx context.Context, id uuid.UUID, actor Actor, open bool) (*models.Restaurant, error) {
	r, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	manage, err := s.canManage(ctx, &actor, r)
	if err != nil {
		return nil, err
	}
	if !manage {
		return nil, ErrForbidden
	}
	if open && r.Status != RestaurantStatusApproved {
		return nil, fmt.Errorf("%w: restaurant must be approved before it can open", ErrConflict)
	}
	r.IsOpen = open
	if err := s.repo.Update(ctx, r, nil); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

func (s *RestaurantService) UpdateStatus(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateRestaurantStatusRequest) (*models.Restaurant, error) {
	if !actor.IsAdmin {
		return nil, ErrForbidden
	}
	r, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	if req.Status != nil {
		r.Status = *req.Status
		if r.Status != RestaurantStatusApproved {
			r.IsOpen = false
		}
	}
	if req.CommissionRate != nil {
		r.CommissionRate = *req.CommissionRate
	}
	if err := s.repo.Update(ctx, r, nil); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

func (s *RestaurantService) Delete(ctx context.Context, id uuid.UUID, actor Actor) error {
	r, err := s.get(ctx, id)
	if err != nil {
		return err
	}
	manage, err := s.canManage(ctx, &actor, r)
	if err != nil {
		return err
	}
	if !manage {
		return ErrForbidden
	}
	if err := mapRepoErr(s.repo.Delete(ctx, id)); err != nil {
		return err
	}
	// Best effort: removing the restaurant's images from Cloudinary.
	if s.uploader != nil {
		_ = s.uploader.DeleteImage(ctx, strVal(r.LogoPublicID))
		_ = s.uploader.DeleteImage(ctx, strVal(r.CoverPublicID))
	}
	return nil
}

// ---------- restaurant images ----------

type restaurantImageKind int

const (
	imageKindLogo restaurantImageKind = iota
	imageKindCover
)

// UploadLogo uploads a new logo for the restaurant, replacing the
// previous one (its Cloudinary file is deleted). Only the restaurant
// owner or an admin can do this.
func (s *RestaurantService) UploadLogo(ctx context.Context, id uuid.UUID, actor Actor, fh *multipart.FileHeader) (*models.Restaurant, error) {
	return s.uploadImage(ctx, id, actor, fh, imageKindLogo)
}

// DeleteLogo removes the restaurant's logo (URL cleared in the DB,
// file deleted from Cloudinary).
func (s *RestaurantService) DeleteLogo(ctx context.Context, id uuid.UUID, actor Actor) (*models.Restaurant, error) {
	return s.deleteImage(ctx, id, actor, imageKindLogo)
}

// UploadCover uploads a new cover image for the restaurant, replacing
// the previous one (its Cloudinary file is deleted). Only the restaurant
// owner or an admin can do this.
func (s *RestaurantService) UploadCover(ctx context.Context, id uuid.UUID, actor Actor, fh *multipart.FileHeader) (*models.Restaurant, error) {
	return s.uploadImage(ctx, id, actor, fh, imageKindCover)
}

// DeleteCover removes the restaurant's cover image (URL cleared in the
// DB, file deleted from Cloudinary).
func (s *RestaurantService) DeleteCover(ctx context.Context, id uuid.UUID, actor Actor) (*models.Restaurant, error) {
	return s.deleteImage(ctx, id, actor, imageKindCover)
}

func (s *RestaurantService) uploadImage(ctx context.Context, id uuid.UUID, actor Actor, fh *multipart.FileHeader, kind restaurantImageKind) (*models.Restaurant, error) {
	if s.uploader == nil {
		return nil, ErrImageUploadNotConfigured
	}
	r, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	manage, err := s.canManage(ctx, &actor, r)
	if err != nil {
		return nil, err
	}
	if !manage {
		return nil, ErrForbidden
	}
	url, publicID, err := s.uploader.UploadImageTo(ctx, fh, restaurantImageFolder)
	if err != nil {
		return nil, err
	}
	var oldPublicID string
	switch kind {
	case imageKindLogo:
		oldPublicID = strVal(r.LogoPublicID)
		r.LogoURL = &url
		r.LogoPublicID = &publicID
	case imageKindCover:
		oldPublicID = strVal(r.CoverPublicID)
		r.CoverImageURL = &url
		r.CoverPublicID = &publicID
	}
	if err := s.repo.Update(ctx, r, nil); err != nil {
		// Roll back the orphan upload; the DB still points at the old image.
		_ = s.uploader.DeleteImage(ctx, publicID)
		return nil, mapRepoErr(err)
	}
	if oldPublicID != "" {
		_ = s.uploader.DeleteImage(ctx, oldPublicID)
	}
	// Re-fetch so the returned UpdatedAt is fresh.
	return s.get(ctx, id)
}

func (s *RestaurantService) deleteImage(ctx context.Context, id uuid.UUID, actor Actor, kind restaurantImageKind) (*models.Restaurant, error) {
	r, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	manage, err := s.canManage(ctx, &actor, r)
	if err != nil {
		return nil, err
	}
	if !manage {
		return nil, ErrForbidden
	}
	var oldPublicID string
	switch kind {
	case imageKindLogo:
		oldPublicID = strVal(r.LogoPublicID)
		r.LogoURL = nil
		r.LogoPublicID = nil
	case imageKindCover:
		oldPublicID = strVal(r.CoverPublicID)
		r.CoverImageURL = nil
		r.CoverPublicID = nil
	}
	if err := s.repo.Update(ctx, r, nil); err != nil {
		return nil, mapRepoErr(err)
	}
	if s.uploader != nil && oldPublicID != "" {
		_ = s.uploader.DeleteImage(ctx, oldPublicID)
	}
	// Re-fetch so the returned UpdatedAt is fresh.
	return s.get(ctx, id)
}

func (s *RestaurantService) ListCategories(ctx context.Context) ([]models.RestaurantCategory, error) {
	cats, err := s.repo.ListCategories(ctx)
	return cats, mapRepoErr(err)
}

func (s *RestaurantService) CreateCategory(ctx context.Context, actor Actor, req dto.CreateRestaurantCategoryRequest) (*models.RestaurantCategory, error) {
	if !actor.IsAdmin {
		return nil, ErrForbidden
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, fmt.Errorf("%w: name is required", ErrInvalidInput)
	}
	c := &models.RestaurantCategory{Name: name}
	if err := s.repo.CreateCategory(ctx, c); err != nil {
		return nil, mapRepoErr(err)
	}
	return c, nil
}

func (s *RestaurantService) DeleteCategory(ctx context.Context, actor Actor, id uuid.UUID) error {
	if !actor.IsAdmin {
		return ErrForbidden
	}
	return mapRepoErr(s.repo.DeleteCategory(ctx, id))
}

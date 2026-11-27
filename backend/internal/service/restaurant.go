package service

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"
)

var (
	ErrRestaurantNotFound      = errors.New("restaurant not found")
	ErrRestaurantForbidden     = errors.New("you do not have access to this restaurant")
	ErrRestaurantOwnerNotFound = errors.New("restaurant owner not found")
	ErrInvalidRestaurantStatus = errors.New("invalid restaurant status")
)

const (
	// Users with this permission (ADMIN) can act on any restaurant.
	permManageAllRestaurants = "restaurants.manage_all"

	RestaurantStatusPending   = "pending"
	RestaurantStatusApproved  = "approved"
	RestaurantStatusRejected  = "rejected"
	RestaurantStatusSuspended = "suspended"
)

var validRestaurantStatuses = map[string]bool{
	RestaurantStatusPending:   true,
	RestaurantStatusApproved:  true,
	RestaurantStatusRejected:  true,
	RestaurantStatusSuspended: true,
}

type RestaurantPermissionChecker interface {
	HasPermission(ctx context.Context, userID uuid.UUID, permissionName string) (bool, error)
}

type RestaurantService struct {
	restaurants *repository.RestaurantRepo
	users       *repository.UserRepo
	authz       RestaurantPermissionChecker
}

func NewRestaurantService(
	restaurants *repository.RestaurantRepo,
	users *repository.UserRepo,
	authz RestaurantPermissionChecker,
) *RestaurantService {
	return &RestaurantService{
		restaurants: restaurants,
		users:       users,
		authz:       authz,
	}
}

type CreateRestaurantInput struct {
	OwnerID        *uuid.UUID // only honoured for admins; otherwise the caller is the owner
	Name           string
	Description    *string
	LogoURL        *string
	CoverImageURL  *string
	Phone          string
	Email          *string
	City           string
	Area           string
	Street         string
	BuildingNumber *string
	Latitude       *float64
	Longitude      *float64
}

type UpdateRestaurantInput struct {
	Name           *string
	Description    *string
	LogoURL        *string
	CoverImageURL  *string
	Phone          *string
	Email          *string
	IsOpen         *bool
	City           *string
	Area           *string
	Street         *string
	BuildingNumber *string
	Latitude       *float64
	Longitude      *float64

	// Admin-only fields.
	Status         *string
	CommissionRate *float64
}

func (s *RestaurantService) Create(
	ctx context.Context,
	actorID uuid.UUID,
	in CreateRestaurantInput,
) (*models.Restaurant, error) {
	isAdmin, err := s.authz.HasPermission(ctx, actorID, permManageAllRestaurants)
	if err != nil {
		return nil, err
	}

	ownerID := actorID
	if in.OwnerID != nil && *in.OwnerID != actorID {
		if !isAdmin {
			return nil, ErrRestaurantForbidden
		}
		if _, err := s.users.FindByID(ctx, *in.OwnerID); err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, ErrRestaurantOwnerNotFound
			}
			return nil, err
		}
		ownerID = *in.OwnerID
	}

	// Restaurants created by owners wait for admin approval.
	status := RestaurantStatusPending
	if isAdmin {
		status = RestaurantStatusApproved
	}

	restaurant := &models.Restaurant{
		OwnerID:        ownerID,
		Name:           in.Name,
		Description:    in.Description,
		LogoURL:        in.LogoURL,
		CoverImageURL:  in.CoverImageURL,
		Phone:          in.Phone,
		Email:          in.Email,
		Status:         status,
		City:           in.City,
		Area:           in.Area,
		Street:         in.Street,
		BuildingNumber: in.BuildingNumber,
		Latitude:       in.Latitude,
		Longitude:      in.Longitude,
	}
	if err := s.restaurants.Create(ctx, restaurant); err != nil {
		return nil, err
	}
	return restaurant, nil
}

// List returns approved restaurants only (public listing).
func (s *RestaurantService) List(
	ctx context.Context,
	filter repository.RestaurantFilter,
) ([]models.Restaurant, int64, error) {
	filter.Status = RestaurantStatusApproved
	return s.restaurants.List(ctx, filter)
}

func (s *RestaurantService) ListMine(ctx context.Context, ownerID uuid.UUID) ([]models.Restaurant, error) {
	return s.restaurants.ListByOwner(ctx, ownerID)
}

// GetPublic returns an approved restaurant with its menu.
func (s *RestaurantService) GetPublic(ctx context.Context, id uuid.UUID) (*models.Restaurant, error) {
	restaurant, err := s.restaurants.FindWithMenu(ctx, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrRestaurantNotFound
		}
		return nil, err
	}
	if restaurant.Status != RestaurantStatusApproved {
		return nil, ErrRestaurantNotFound
	}
	return restaurant, nil
}

func (s *RestaurantService) Update(
	ctx context.Context,
	actorID, id uuid.UUID,
	in UpdateRestaurantInput,
) (*models.Restaurant, error) {
	restaurant, isAdmin, err := s.loadForActor(ctx, actorID, id)
	if err != nil {
		return nil, err
	}

	if in.Status != nil || in.CommissionRate != nil {
		if !isAdmin {
			return nil, ErrRestaurantForbidden
		}
	}
	if in.Status != nil {
		if !validRestaurantStatuses[*in.Status] {
			return nil, ErrInvalidRestaurantStatus
		}
		restaurant.Status = *in.Status
	}
	if in.CommissionRate != nil {
		restaurant.CommissionRate = *in.CommissionRate
	}

	if in.Name != nil {
		restaurant.Name = *in.Name
	}
	if in.Description != nil {
		restaurant.Description = in.Description
	}
	if in.LogoURL != nil {
		restaurant.LogoURL = in.LogoURL
	}
	if in.CoverImageURL != nil {
		restaurant.CoverImageURL = in.CoverImageURL
	}
	if in.Phone != nil {
		restaurant.Phone = *in.Phone
	}
	if in.Email != nil {
		restaurant.Email = in.Email
	}
	if in.IsOpen != nil {
		restaurant.IsOpen = *in.IsOpen
	}
	if in.City != nil {
		restaurant.City = *in.City
	}
	if in.Area != nil {
		restaurant.Area = *in.Area
	}
	if in.Street != nil {
		restaurant.Street = *in.Street
	}
	if in.BuildingNumber != nil {
		restaurant.BuildingNumber = in.BuildingNumber
	}
	if in.Latitude != nil {
		restaurant.Latitude = in.Latitude
	}
	if in.Longitude != nil {
		restaurant.Longitude = in.Longitude
	}

	if err := s.restaurants.Update(ctx, restaurant); err != nil {
		return nil, err
	}
	return restaurant, nil
}

func (s *RestaurantService) Delete(ctx context.Context, actorID, id uuid.UUID) error {
	if _, _, err := s.loadForActor(ctx, actorID, id); err != nil {
		return err
	}
	return s.restaurants.Delete(ctx, id)
}

// loadForActor loads the restaurant and checks the actor owns it or is an admin.
func (s *RestaurantService) loadForActor(
	ctx context.Context,
	actorID, id uuid.UUID,
) (*models.Restaurant, bool, error) {
	restaurant, err := s.restaurants.FindByID(ctx, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, false, ErrRestaurantNotFound
		}
		return nil, false, err
	}

	isAdmin, err := s.authz.HasPermission(ctx, actorID, permManageAllRestaurants)
	if err != nil {
		return nil, false, err
	}
	if !isAdmin && restaurant.OwnerID != actorID {
		return nil, false, ErrRestaurantForbidden
	}
	return restaurant, isAdmin, nil
}
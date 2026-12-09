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
)

type MenuService struct {
	restaurants *repository.RestaurantRepository
	menu        *repository.MenuRepository
	// uploader is nil when Cloudinary is not configured; image upload
	// endpoints then answer 503 instead of failing at startup.
	uploader *CloudinaryUploader
}

func NewMenuService(restaurants *repository.RestaurantRepository, menu *repository.MenuRepository, uploader *CloudinaryUploader) *MenuService {
	return &MenuService{restaurants: restaurants, menu: menu, uploader: uploader}
}

func (s *MenuService) visibleRestaurant(ctx context.Context, id uuid.UUID, actor *Actor) (*models.Restaurant, bool, error) {
	r, err := s.restaurants.FindByID(ctx, id)
	if err != nil {
		return nil, false, mapRepoErr(err)
	}
	manage, err := s.canManage(ctx, actor, r)
	if err != nil {
		return nil, false, err
	}
	return r, manage, nil
}

func (s *MenuService) canManage(ctx context.Context, actor *Actor, r *models.Restaurant) (bool, error) {
	if actor == nil {
		return false, nil
	}
	if actor.IsAdmin {
		return true, nil
	}
	if r.OwnerID != actor.UserID {
		return false, nil
	}
	primary, err := s.restaurants.FindPrimaryByOwner(ctx, actor.UserID)
	if errors.Is(err, repository.ErrNotFound) {
		return false, nil
	}
	if err != nil {
		return false, mapRepoErr(err)
	}
	return primary.ID == r.ID, nil
}

func (s *MenuService) manageableRestaurant(ctx context.Context, id uuid.UUID, actor Actor) (*models.Restaurant, error) {
	r, err := s.restaurants.FindByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	manage, err := s.canManage(ctx, &actor, r)
	if err != nil {
		return nil, err
	}
	if !manage {
		return nil, ErrForbidden
	}
	return r, nil
}

func restaurantHasCategory(restaurant *models.Restaurant, categoryID uuid.UUID) bool {
	for _, category := range restaurant.RestaurantCategories {
		if category.ID == categoryID {
			return true
		}
	}
	return false
}

func (s *MenuService) GetMenu(ctx context.Context, restaurantID uuid.UUID, actor *Actor) ([]models.Category, error) {
	restaurant, manage, err := s.visibleRestaurant(ctx, restaurantID, actor)
	if err != nil {
		return nil, err
	}
	products, err := s.menu.ListMenuProducts(ctx, restaurantID, !manage)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	categories := make([]models.Category, 0, len(restaurant.RestaurantCategories))
	for _, restaurantCategory := range restaurant.RestaurantCategories {
		category := models.Category{
			ID: restaurantCategory.ID, RestaurantID: restaurantID,
			Name: restaurantCategory.Name, IsActive: true,
			Products: make([]models.Product, 0),
		}
		for _, product := range products {
			if product.CategoryID == restaurantCategory.ID {
				category.Products = append(category.Products, product)
			}
		}
		categories = append(categories, category)
	}
	return categories, nil
}

func (s *MenuService) ListCategories(ctx context.Context, restaurantID uuid.UUID, actor *Actor) ([]models.Category, error) {
	_, manage, err := s.visibleRestaurant(ctx, restaurantID, actor)
	if err != nil {
		return nil, err
	}
	cats, err := s.menu.ListCategories(ctx, restaurantID, !manage)
	return cats, mapRepoErr(err)
}

func (s *MenuService) CreateCategory(ctx context.Context, restaurantID uuid.UUID, actor Actor, req dto.CreateMenuCategoryRequest) (*models.Category, error) {
	if _, err := s.manageableRestaurant(ctx, restaurantID, actor); err != nil {
		return nil, err
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, fmt.Errorf("%w: name is required", ErrInvalidInput)
	}
	c := &models.Category{
		RestaurantID: restaurantID, Name: name,
		Description: req.Description, ImageURL: req.ImageURL, IsActive: true,
	}
	if req.SortOrder != nil {
		c.SortOrder = *req.SortOrder
	}
	if req.IsActive != nil {
		c.IsActive = *req.IsActive
	}
	if err := s.menu.CreateCategory(ctx, c); err != nil {
		return nil, mapRepoErr(err)
	}
	return c, nil
}

func (s *MenuService) UpdateCategory(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateMenuCategoryRequest) (*models.Category, error) {
	c, err := s.menu.FindCategoryByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if _, err := s.manageableRestaurant(ctx, c.RestaurantID, actor); err != nil {
		return nil, err
	}
	if req.Name != nil {
		if name := strings.TrimSpace(*req.Name); name != "" {
			c.Name = name
		}
	}
	if req.Description != nil {
		c.Description = req.Description
	}
	if req.ImageURL != nil {
		c.ImageURL = req.ImageURL
	}
	if req.SortOrder != nil {
		c.SortOrder = *req.SortOrder
	}
	if req.IsActive != nil {
		c.IsActive = *req.IsActive
	}
	if err := s.menu.UpdateCategory(ctx, c); err != nil {
		return nil, mapRepoErr(err)
	}
	fresh, err := s.menu.FindCategoryByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return fresh, nil
}

func (s *MenuService) DeleteCategory(ctx context.Context, id uuid.UUID, actor Actor) error {
	c, err := s.menu.FindCategoryByID(ctx, id)
	if err != nil {
		return mapRepoErr(err)
	}
	if _, err := s.manageableRestaurant(ctx, c.RestaurantID, actor); err != nil {
		return err
	}
	n, err := s.menu.CountProductsInCategory(ctx, id)
	if err != nil {
		return mapRepoErr(err)
	}
	if n > 0 {
		return fmt.Errorf("%w: category still has %d product(s); move or delete them first", ErrConflict, n)
	}
	return mapRepoErr(s.menu.DeleteCategory(ctx, id))
}

func (s *MenuService) ListProducts(ctx context.Context, restaurantID uuid.UUID, actor *Actor, q dto.ProductListQuery) ([]models.Product, int64, error) {
	_, manage, err := s.visibleRestaurant(ctx, restaurantID, actor)
	if err != nil {
		return nil, 0, err
	}
	f := repository.ProductFilter{
		OnlyAvailable: q.Available, Query: q.Q,
		OnlyActiveCategories: !manage,
		Offset:               q.Offset(), Limit: q.PageSize,
	}
	if !manage {
		onlyAvailable := true
		f.OnlyAvailable = &onlyAvailable
	}
	if q.CategoryID != "" {
		id, err := uuid.Parse(q.CategoryID)
		if err != nil {
			return nil, 0, fmt.Errorf("%w: category_id must be a UUID", ErrInvalidInput)
		}
		f.CategoryID = &id
	}
	items, total, err := s.menu.ListProducts(ctx, restaurantID, f)
	return items, total, mapRepoErr(err)
}

func (s *MenuService) GetProduct(ctx context.Context, id uuid.UUID, actor *Actor) (*models.Product, error) {
	p, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	restaurant, manage, err := s.visibleRestaurant(ctx, p.RestaurantID, actor)
	if err != nil {
		return nil, err
	}
	if !manage {
		if !p.IsAvailable || !restaurantHasCategory(restaurant, p.CategoryID) {
			return nil, ErrNotFound
		}
	}
	return p, nil
}

func (s *MenuService) CreateProduct(ctx context.Context, restaurantID uuid.UUID, actor Actor, req dto.CreateProductRequest) (*models.Product, error) {
	restaurant, err := s.manageableRestaurant(ctx, restaurantID, actor)
	if err != nil {
		return nil, err
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, fmt.Errorf("%w: name is required", ErrInvalidInput)
	}
	if !restaurantHasCategory(restaurant, req.CategoryID) {
		return nil, fmt.Errorf("%w: category_id must be assigned to this restaurant", ErrInvalidInput)
	}
	p := &models.Product{
		RestaurantID: restaurantID, CategoryID: req.CategoryID, Name: name,
		Description: req.Description, Price: req.Price, ImageURL: req.ImageURL,
		IsAvailable: true,
	}
	if req.PreparationTimeMinutes != nil {
		p.PreparationTimeMinutes = *req.PreparationTimeMinutes
	}
	if req.IsAvailable != nil {
		p.IsAvailable = *req.IsAvailable
	}
	if err := s.menu.CreateProduct(ctx, p); err != nil {
		return nil, mapRepoErr(err)
	}
	return p, nil
}

func (s *MenuService) UpdateProduct(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateProductRequest) (*models.Product, error) {
	p, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	restaurant, err := s.manageableRestaurant(ctx, p.RestaurantID, actor)
	if err != nil {
		return nil, err
	}
	if req.CategoryID != nil {
		if !restaurantHasCategory(restaurant, *req.CategoryID) {
			return nil, fmt.Errorf("%w: category_id must be assigned to this restaurant", ErrInvalidInput)
		}
		p.CategoryID = *req.CategoryID
	}
	if req.Name != nil {
		if name := strings.TrimSpace(*req.Name); name != "" {
			p.Name = name
		}
	}
	if req.Description != nil {
		p.Description = req.Description
	}
	if req.Price != nil {
		p.Price = *req.Price
	}
	if req.ImageURL != nil {
		p.ImageURL = req.ImageURL
	}
	if req.PreparationTimeMinutes != nil {
		p.PreparationTimeMinutes = *req.PreparationTimeMinutes
	}
	if req.IsAvailable != nil {
		p.IsAvailable = *req.IsAvailable
	}
	if err := s.menu.UpdateProduct(ctx, p); err != nil {
		return nil, mapRepoErr(err)
	}
	fresh, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return fresh, nil
}

func (s *MenuService) SetAvailability(ctx context.Context, id uuid.UUID, actor Actor, available bool) (*models.Product, error) {
	return s.UpdateProduct(ctx, id, actor, dto.UpdateProductRequest{IsAvailable: &available})
}

func (s *MenuService) DeleteProduct(ctx context.Context, id uuid.UUID, actor Actor) error {
	p, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		return mapRepoErr(err)
	}
	if _, err := s.manageableRestaurant(ctx, p.RestaurantID, actor); err != nil {
		return err
	}
	if err := mapRepoErr(s.menu.DeleteProduct(ctx, id)); err != nil {
		return err
	}
	// Best effort: removing the product's image from Cloudinary.
	if s.uploader != nil {
		_ = s.uploader.DeleteImage(ctx, strVal(p.ImagePublicID))
	}
	return nil
}

// ---------- product images ----------

// UploadProductImage uploads a new image for the product, replacing the
// previous one (its Cloudinary file is deleted). Only the restaurant
// owner or an admin can do this.
func (s *MenuService) UploadProductImage(ctx context.Context, id uuid.UUID, actor Actor, fh *multipart.FileHeader) (*models.Product, error) {
	if s.uploader == nil {
		return nil, ErrImageUploadNotConfigured
	}
	p, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if _, err := s.manageableRestaurant(ctx, p.RestaurantID, actor); err != nil {
		return nil, err
	}
	url, publicID, err := s.uploader.UploadImage(ctx, fh)
	if err != nil {
		return nil, err
	}
	oldPublicID := strVal(p.ImagePublicID)
	p.ImageURL = &url
	p.ImagePublicID = &publicID
	if err := s.menu.UpdateProduct(ctx, p); err != nil {
		// Roll back the orphan upload; the DB still points at the old image.
		_ = s.uploader.DeleteImage(ctx, publicID)
		return nil, mapRepoErr(err)
	}
	if oldPublicID != "" {
		_ = s.uploader.DeleteImage(ctx, oldPublicID)
	}
	// Re-fetch so the returned UpdatedAt is fresh.
	fresh, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return fresh, nil
}

// DeleteProductImage removes the product's image (URL cleared in the DB,
// file deleted from Cloudinary).
func (s *MenuService) DeleteProductImage(ctx context.Context, id uuid.UUID, actor Actor) (*models.Product, error) {
	p, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if _, err := s.manageableRestaurant(ctx, p.RestaurantID, actor); err != nil {
		return nil, err
	}
	oldPublicID := strVal(p.ImagePublicID)
	p.ImageURL = nil
	p.ImagePublicID = nil
	if err := s.menu.UpdateProduct(ctx, p); err != nil {
		return nil, mapRepoErr(err)
	}
	if s.uploader != nil && oldPublicID != "" {
		_ = s.uploader.DeleteImage(ctx, oldPublicID)
	}
	// Re-fetch so the returned UpdatedAt is fresh.
	fresh, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return fresh, nil
}

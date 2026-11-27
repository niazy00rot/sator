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
	ErrCategoryNotFound = errors.New("category not found")
	ErrProductNotFound  = errors.New("product not found")
	ErrCategoryNotEmpty = errors.New("category still has products")
	ErrInvalidCategory  = errors.New("category does not belong to this restaurant")
)

type MenuService struct {
	menu        *repository.MenuRepo
	restaurants *repository.RestaurantRepo
	authz       RestaurantPermissionChecker
}

func NewMenuService(
	menu *repository.MenuRepo,
	restaurants *repository.RestaurantRepo,
	authz RestaurantPermissionChecker,
) *MenuService {
	return &MenuService{
		menu:        menu,
		restaurants: restaurants,
		authz:       authz,
	}
}

type CreateCategoryInput struct {
	Name        string
	Description *string
	ImageURL    *string
	SortOrder   int
	IsActive    *bool // defaults to true
}

type UpdateCategoryInput struct {
	Name        *string
	Description *string
	ImageURL    *string
	SortOrder   *int
	IsActive    *bool
}

type CreateProductInput struct {
	CategoryID             uuid.UUID
	Name                   string
	Description            *string
	Price                  float64
	ImageURL               *string
	PreparationTimeMinutes int
	IsAvailable            *bool // defaults to true
}

type UpdateProductInput struct {
	CategoryID             *uuid.UUID
	Name                   *string
	Description            *string
	Price                  *float64
	ImageURL               *string
	PreparationTimeMinutes *int
	IsAvailable            *bool
}

// ---------- Public reads (approved restaurants only) ----------

func (s *MenuService) ListCategories(ctx context.Context, restaurantID uuid.UUID) ([]models.Category, error) {
	if err := s.requireApprovedRestaurant(ctx, restaurantID); err != nil {
		return nil, err
	}
	return s.menu.ListCategories(ctx, restaurantID, true)
}

func (s *MenuService) ListProducts(
	ctx context.Context,
	restaurantID uuid.UUID,
	filter repository.ProductFilter,
) ([]models.Product, int64, error) {
	if err := s.requireApprovedRestaurant(ctx, restaurantID); err != nil {
		return nil, 0, err
	}
	filter.RestaurantID = restaurantID
	filter.OnlyVisible = true
	return s.menu.ListProducts(ctx, filter)
}

func (s *MenuService) GetProduct(ctx context.Context, productID uuid.UUID) (*models.Product, error) {
	product, err := s.findProduct(ctx, productID)
	if err != nil {
		return nil, err
	}
	if err := s.requireApprovedRestaurant(ctx, product.RestaurantID); err != nil {
		return nil, ErrProductNotFound
	}
	category, err := s.menu.FindCategoryByID(ctx, product.CategoryID)
	if err != nil || !category.IsActive {
		if err == nil || errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProductNotFound
		}
		return nil, err
	}
	return product, nil
}

// ---------- Manager reads (owner/admin; includes hidden items) ----------

func (s *MenuService) ManageListCategories(
	ctx context.Context,
	actorID, restaurantID uuid.UUID,
) ([]models.Category, error) {
	if err := s.authorizeRestaurant(ctx, actorID, restaurantID); err != nil {
		return nil, err
	}
	return s.menu.ListCategories(ctx, restaurantID, false)
}

func (s *MenuService) ManageListProducts(
	ctx context.Context,
	actorID, restaurantID uuid.UUID,
	filter repository.ProductFilter,
) ([]models.Product, int64, error) {
	if err := s.authorizeRestaurant(ctx, actorID, restaurantID); err != nil {
		return nil, 0, err
	}
	filter.RestaurantID = restaurantID
	filter.OnlyVisible = false
	return s.menu.ListProducts(ctx, filter)
}

// ---------- Categories ----------

func (s *MenuService) CreateCategory(
	ctx context.Context,
	actorID, restaurantID uuid.UUID,
	in CreateCategoryInput,
) (*models.Category, error) {
	if err := s.authorizeRestaurant(ctx, actorID, restaurantID); err != nil {
		return nil, err
	}

	isActive := true
	if in.IsActive != nil {
		isActive = *in.IsActive
	}

	category := &models.Category{
		RestaurantID: restaurantID,
		Name:         in.Name,
		Description:  in.Description,
		ImageURL:     in.ImageURL,
		SortOrder:    in.SortOrder,
		IsActive:     isActive,
	}
	if err := s.menu.CreateCategory(ctx, category); err != nil {
		return nil, err
	}
	return category, nil
}

func (s *MenuService) UpdateCategory(
	ctx context.Context,
	actorID, categoryID uuid.UUID,
	in UpdateCategoryInput,
) (*models.Category, error) {
	category, err := s.findCategory(ctx, categoryID)
	if err != nil {
		return nil, err
	}
	if err := s.authorizeRestaurant(ctx, actorID, category.RestaurantID); err != nil {
		return nil, err
	}

	if in.Name != nil {
		category.Name = *in.Name
	}
	if in.Description != nil {
		category.Description = in.Description
	}
	if in.ImageURL != nil {
		category.ImageURL = in.ImageURL
	}
	if in.SortOrder != nil {
		category.SortOrder = *in.SortOrder
	}
	if in.IsActive != nil {
		category.IsActive = *in.IsActive
	}

	if err := s.menu.UpdateCategory(ctx, category); err != nil {
		return nil, err
	}
	return category, nil
}

// DeleteCategory only deletes empty categories. Because products are soft
// deleted, a category that ever had products can't be removed; deactivate it
// with is_active=false instead.
func (s *MenuService) DeleteCategory(ctx context.Context, actorID, categoryID uuid.UUID) error {
	category, err := s.findCategory(ctx, categoryID)
	if err != nil {
		return err
	}
	if err := s.authorizeRestaurant(ctx, actorID, category.RestaurantID); err != nil {
		return err
	}

	count, err := s.menu.CountProductsInCategory(ctx, categoryID)
	if err != nil {
		return err
	}
	if count > 0 {
		return ErrCategoryNotEmpty
	}
	return s.menu.DeleteCategory(ctx, categoryID)
}

// ---------- Products ----------

func (s *MenuService) CreateProduct(
	ctx context.Context,
	actorID, restaurantID uuid.UUID,
	in CreateProductInput,
) (*models.Product, error) {
	if err := s.authorizeRestaurant(ctx, actorID, restaurantID); err != nil {
		return nil, err
	}
	if err := s.ensureCategoryInRestaurant(ctx, in.CategoryID, restaurantID); err != nil {
		return nil, err
	}

	isAvailable := true
	if in.IsAvailable != nil {
		isAvailable = *in.IsAvailable
	}

	product := &models.Product{
		RestaurantID:           restaurantID,
		CategoryID:             in.CategoryID,
		Name:                   in.Name,
		Description:            in.Description,
		Price:                  in.Price,
		ImageURL:               in.ImageURL,
		PreparationTimeMinutes: in.PreparationTimeMinutes,
		IsAvailable:            isAvailable,
	}
	if err := s.menu.CreateProduct(ctx, product); err != nil {
		return nil, err
	}
	return product, nil
}

func (s *MenuService) UpdateProduct(
	ctx context.Context,
	actorID, productID uuid.UUID,
	in UpdateProductInput,
) (*models.Product, error) {
	product, err := s.findProduct(ctx, productID)
	if err != nil {
		return nil, err
	}
	if err := s.authorizeRestaurant(ctx, actorID, product.RestaurantID); err != nil {
		return nil, err
	}

	if in.CategoryID != nil {
		if err := s.ensureCategoryInRestaurant(ctx, *in.CategoryID, product.RestaurantID); err != nil {
			return nil, err
		}
		product.CategoryID = *in.CategoryID
	}
	if in.Name != nil {
		product.Name = *in.Name
	}
	if in.Description != nil {
		product.Description = in.Description
	}
	if in.Price != nil {
		product.Price = *in.Price
	}
	if in.ImageURL != nil {
		product.ImageURL = in.ImageURL
	}
	if in.PreparationTimeMinutes != nil {
		product.PreparationTimeMinutes = *in.PreparationTimeMinutes
	}
	if in.IsAvailable != nil {
		product.IsAvailable = *in.IsAvailable
	}

	if err := s.menu.UpdateProduct(ctx, product); err != nil {
		return nil, err
	}
	return product, nil
}

func (s *MenuService) DeleteProduct(ctx context.Context, actorID, productID uuid.UUID) error {
	product, err := s.findProduct(ctx, productID)
	if err != nil {
		return err
	}
	if err := s.authorizeRestaurant(ctx, actorID, product.RestaurantID); err != nil {
		return err
	}
	return s.menu.DeleteProduct(ctx, productID)
}

// ---------- Helpers ----------

func (s *MenuService) requireApprovedRestaurant(ctx context.Context, restaurantID uuid.UUID) error {
	restaurant, err := s.restaurants.FindByID(ctx, restaurantID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrRestaurantNotFound
		}
		return err
	}
	if restaurant.Status != RestaurantStatusApproved {
		return ErrRestaurantNotFound
	}
	return nil
}

// authorizeRestaurant checks the actor owns the restaurant or is an admin.
func (s *MenuService) authorizeRestaurant(ctx context.Context, actorID, restaurantID uuid.UUID) error {
	restaurant, err := s.restaurants.FindByID(ctx, restaurantID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrRestaurantNotFound
		}
		return err
	}
	isAdmin, err := s.authz.HasPermission(ctx, actorID, permManageAllRestaurants)
	if err != nil {
		return err
	}
	if !isAdmin && restaurant.OwnerID != actorID {
		return ErrRestaurantForbidden
	}
	return nil
}

func (s *MenuService) ensureCategoryInRestaurant(ctx context.Context, categoryID, restaurantID uuid.UUID) error {
	category, err := s.menu.FindCategoryByID(ctx, categoryID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrInvalidCategory
		}
		return err
	}
	if category.RestaurantID != restaurantID {
		return ErrInvalidCategory
	}
	return nil
}

func (s *MenuService) findCategory(ctx context.Context, id uuid.UUID) (*models.Category, error) {
	category, err := s.menu.FindCategoryByID(ctx, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrCategoryNotFound
		}
		return nil, err
	}
	return category, nil
}

func (s *MenuService) findProduct(ctx context.Context, id uuid.UUID) (*models.Product, error) {
	product, err := s.menu.FindProductByID(ctx, id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrProductNotFound
		}
		return nil, err
	}
	return product, nil
}
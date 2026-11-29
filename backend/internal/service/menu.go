package service

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"

	"github.com/google/uuid"
)

type MenuService struct {
	restaurants *repository.RestaurantRepository
	menu        *repository.MenuRepository
}

func NewMenuService(restaurants *repository.RestaurantRepository, menu *repository.MenuRepository) *MenuService {
	return &MenuService{restaurants: restaurants, menu: menu}
}

// visibleRestaurant: approved restaurants are public; others only for owner/admin.
func (s *MenuService) visibleRestaurant(ctx context.Context, id uuid.UUID, actor *Actor) (*models.Restaurant, bool, error) {
	r, err := s.restaurants.FindByID(ctx, id)
	if err != nil {
		return nil, false, mapRepoErr(err)
	}
	manage := canManage(actor, r)
	if !manage && r.Status != RestaurantStatusApproved {
		return nil, false, ErrNotFound
	}
	return r, manage, nil
}

func (s *MenuService) manageableRestaurant(ctx context.Context, id uuid.UUID, actor Actor) (*models.Restaurant, error) {
	r, err := s.restaurants.FindByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if !canManage(&actor, r) {
		return nil, ErrForbidden
	}
	return r, nil
}

// categoryBelongsTo ensures the menu category exists and belongs to the restaurant.
func (s *MenuService) categoryBelongsTo(ctx context.Context, categoryID, restaurantID uuid.UUID) error {
	c, err := s.menu.FindCategoryByID(ctx, categoryID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return fmt.Errorf("%w: category_id does not exist", ErrInvalidInput)
		}
		return mapRepoErr(err)
	}
	if c.RestaurantID != restaurantID {
		return fmt.Errorf("%w: category belongs to a different restaurant", ErrInvalidInput)
	}
	return nil
}

// ---------- menu categories ----------

// GetMenu returns categories with their products nested.
func (s *MenuService) GetMenu(ctx context.Context, restaurantID uuid.UUID, actor *Actor) ([]models.Category, error) {
	_, manage, err := s.visibleRestaurant(ctx, restaurantID, actor)
	if err != nil {
		return nil, err
	}
	cats, err := s.menu.ListCategories(ctx, restaurantID, !manage, true)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if !manage {
		// Non-managers must not see unavailable products.
		for i := range cats {
			kept := cats[i].Products[:0]
			for _, p := range cats[i].Products {
				if p.IsAvailable {
					kept = append(kept, p)
				}
			}
			cats[i].Products = kept
		}
	}
	return cats, nil
}

func (s *MenuService) ListCategories(ctx context.Context, restaurantID uuid.UUID, actor *Actor) ([]models.Category, error) {
	_, manage, err := s.visibleRestaurant(ctx, restaurantID, actor)
	if err != nil {
		return nil, err
	}
	cats, err := s.menu.ListCategories(ctx, restaurantID, !manage, false)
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
	// Re-fetch so the returned UpdatedAt is fresh.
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

// ---------- products ----------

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
		// Non-managers only ever see available products.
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
	_, manage, err := s.visibleRestaurant(ctx, p.RestaurantID, actor)
	if err != nil {
		return nil, err
	}
	if !manage {
		if !p.IsAvailable {
			return nil, ErrNotFound
		}
		c, err := s.menu.FindCategoryByID(ctx, p.CategoryID)
		if err != nil || !c.IsActive {
			return nil, ErrNotFound
		}
	}
	return p, nil
}

func (s *MenuService) CreateProduct(ctx context.Context, restaurantID uuid.UUID, actor Actor, req dto.CreateProductRequest) (*models.Product, error) {
	if _, err := s.manageableRestaurant(ctx, restaurantID, actor); err != nil {
		return nil, err
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, fmt.Errorf("%w: name is required", ErrInvalidInput)
	}
	if err := s.categoryBelongsTo(ctx, req.CategoryID, restaurantID); err != nil {
		return nil, err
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
	if _, err := s.manageableRestaurant(ctx, p.RestaurantID, actor); err != nil {
		return nil, err
	}
	if req.CategoryID != nil {
		if err := s.categoryBelongsTo(ctx, *req.CategoryID, p.RestaurantID); err != nil {
			return nil, err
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
	// Re-fetch so the returned UpdatedAt is fresh.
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
	return mapRepoErr(s.menu.DeleteProduct(ctx, id))
}

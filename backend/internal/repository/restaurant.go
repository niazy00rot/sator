package repository

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"sator.local/backend/internal/models"
)

type RestaurantRepo struct {
	db *gorm.DB
}

func NewRestaurantRepo(db *gorm.DB) *RestaurantRepo {
	return &RestaurantRepo{
		db: db,
	}
}

type RestaurantFilter struct {
	City     string
	Area     string
	Search   string
	Status   string
	IsOpen   *bool
	Page     int
	PageSize int
}

func (r *RestaurantRepo) Create(ctx context.Context, restaurant *models.Restaurant) error {
	return r.db.WithContext(ctx).
		Omit(clause.Associations).
		Create(restaurant).Error
}

// FindByID returns the restaurant row only (no categories or products).
func (r *RestaurantRepo) FindByID(ctx context.Context, id uuid.UUID) (*models.Restaurant, error) {
	var restaurant models.Restaurant
	if err := r.db.WithContext(ctx).First(&restaurant, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &restaurant, nil
}

// FindWithMenu returns the restaurant with its active categories and their products.
func (r *RestaurantRepo) FindWithMenu(ctx context.Context, id uuid.UUID) (*models.Restaurant, error) {
	var restaurant models.Restaurant
	err := r.db.WithContext(ctx).
		Preload("Categories", func(db *gorm.DB) *gorm.DB {
			return db.Where("is_active = ?", true).Order("sort_order ASC, name ASC")
		}).
		Preload("Categories.Products", func(db *gorm.DB) *gorm.DB {
			return db.Order("name ASC")
		}).
		First(&restaurant, "id = ?", id).Error
	if err != nil {
		return nil, err
	}
	return &restaurant, nil
}

func (r *RestaurantRepo) List(ctx context.Context, f RestaurantFilter) ([]models.Restaurant, int64, error) {
	q := r.db.WithContext(ctx).Model(&models.Restaurant{})

	if f.Status != "" {
		q = q.Where("status = ?", f.Status)
	}
	if f.City != "" {
		q = q.Where("LOWER(city) = LOWER(?)", f.City)
	}
	if f.Area != "" {
		q = q.Where("LOWER(area) = LOWER(?)", f.Area)
	}
	if f.Search != "" {
		q = q.Where("name ILIKE ?", "%"+f.Search+"%")
	}
	if f.IsOpen != nil {
		q = q.Where("is_open = ?", *f.IsOpen)
	}

	// Make the chain safe to reuse for both Count and Find.
	q = q.Session(&gorm.Session{})

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var restaurants []models.Restaurant
	err := q.Preload("Categories", func(db *gorm.DB) *gorm.DB {
		return db.Where("is_active = ?", true).Order("sort_order ASC, name ASC")
	}).Order("created_at DESC").
		Limit(f.PageSize).
		Offset((f.Page - 1) * f.PageSize).
		Find(&restaurants).Error
	if err != nil {
		return nil, 0, err
	}
	return restaurants, total, nil
}

func (r *RestaurantRepo) ListByOwner(ctx context.Context, ownerID uuid.UUID) ([]models.Restaurant, error) {
	var restaurants []models.Restaurant
	err := r.db.WithContext(ctx).
		Where("owner_id = ?", ownerID).
		Order("created_at DESC").
		Find(&restaurants).Error
	return restaurants, err
}

func (r *RestaurantRepo) Update(ctx context.Context, restaurant *models.Restaurant) error {
	return r.db.WithContext(ctx).
		Omit(clause.Associations).
		Save(restaurant).Error
}

// Delete is a soft delete because models.Restaurant has DeletedAt.
func (r *RestaurantRepo) Delete(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).
		Delete(&models.Restaurant{}, "id = ?", id).Error
}
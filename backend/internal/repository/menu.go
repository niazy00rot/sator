package repository

import (
	"context"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"sator.local/backend/internal/models"
)

type MenuRepo struct {
	db *gorm.DB
}

func NewMenuRepo(db *gorm.DB) *MenuRepo {
	return &MenuRepo{
		db: db,
	}
}

// ---------- Categories ----------

// CreateCategory works around a GORM quirk: a zero-value bool with a
// `default:true` tag is replaced by the default on insert, so an explicit
// false must be written with a follow-up update.
func (r *MenuRepo) CreateCategory(ctx context.Context, c *models.Category) error {
	wantActive := c.IsActive
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Create(c).Error; err != nil {
			return err
		}
		if !wantActive {
			if err := tx.Model(c).Update("is_active", false).Error; err != nil {
				return err
			}
			c.IsActive = false
		}
		return nil
	})
}

func (r *MenuRepo) FindCategoryByID(ctx context.Context, id uuid.UUID) (*models.Category, error) {
	var category models.Category
	if err := r.db.WithContext(ctx).First(&category, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &category, nil
}

func (r *MenuRepo) ListCategories(ctx context.Context, restaurantID uuid.UUID, onlyActive bool) ([]models.Category, error) {
	q := r.db.WithContext(ctx).Where("restaurant_id = ?", restaurantID)
	if onlyActive {
		q = q.Where("is_active = ?", true)
	}
	var categories []models.Category
	err := q.Order("sort_order ASC, name ASC").Find(&categories).Error
	return categories, err
}

func (r *MenuRepo) UpdateCategory(ctx context.Context, c *models.Category) error {
	return r.db.WithContext(ctx).Omit(clause.Associations).Save(c).Error
}

// CountProductsInCategory counts soft-deleted products too, because they still
// reference the category through the foreign key.
func (r *MenuRepo) CountProductsInCategory(ctx context.Context, categoryID uuid.UUID) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Unscoped().
		Model(&models.Product{}).
		Where("category_id = ?", categoryID).
		Count(&n).Error
	return n, err
}

func (r *MenuRepo) DeleteCategory(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Delete(&models.Category{}, "id = ?", id).Error
}

// ---------- Products ----------

type ProductFilter struct {
	RestaurantID uuid.UUID
	CategoryID   *uuid.UUID
	IsAvailable  *bool
	Search       string
	OnlyVisible  bool // public view: hide products whose category is inactive
	Page         int
	PageSize     int
}

// CreateProduct has the same zero-value bool workaround as CreateCategory.
func (r *MenuRepo) CreateProduct(ctx context.Context, p *models.Product) error {
	wantAvailable := p.IsAvailable
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Create(p).Error; err != nil {
			return err
		}
		if !wantAvailable {
			if err := tx.Model(p).Update("is_available", false).Error; err != nil {
				return err
			}
			p.IsAvailable = false
		}
		return nil
	})
}

func (r *MenuRepo) FindProductByID(ctx context.Context, id uuid.UUID) (*models.Product, error) {
	var product models.Product
	if err := r.db.WithContext(ctx).First(&product, "id = ?", id).Error; err != nil {
		return nil, err
	}
	return &product, nil
}

func (r *MenuRepo) ListProducts(ctx context.Context, f ProductFilter) ([]models.Product, int64, error) {
	q := r.db.WithContext(ctx).
		Model(&models.Product{}).
		Joins("JOIN categories ON categories.id = products.category_id").
		Where("products.restaurant_id = ?", f.RestaurantID)

	if f.OnlyVisible {
		q = q.Where("categories.is_active = ?", true)
	}
	if f.CategoryID != nil {
		q = q.Where("products.category_id = ?", *f.CategoryID)
	}
	if f.IsAvailable != nil {
		q = q.Where("products.is_available = ?", *f.IsAvailable)
	}
	if f.Search != "" {
		q = q.Where("products.name ILIKE ?", "%"+f.Search+"%")
	}

	q = q.Session(&gorm.Session{})

	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}

	var products []models.Product
	err := q.Select("products.*").
		Order("categories.sort_order ASC, products.name ASC").
		Limit(f.PageSize).
		Offset((f.Page - 1) * f.PageSize).
		Find(&products).Error
	if err != nil {
		return nil, 0, err
	}
	return products, total, nil
}

func (r *MenuRepo) UpdateProduct(ctx context.Context, p *models.Product) error {
	return r.db.WithContext(ctx).Omit(clause.Associations).Save(p).Error
}

// DeleteProduct is a soft delete because models.Product has DeletedAt.
func (r *MenuRepo) DeleteProduct(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Delete(&models.Product{}, "id = ?", id).Error
}
package repository

import (
	"context"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type ProductFilter struct {
	CategoryID           *uuid.UUID
	OnlyAvailable        *bool
	OnlyActiveCategories bool
	Query                string
	Offset               int
	Limit                int
}

type MenuRepository struct{ db *gorm.DB }

func NewMenuRepository(db *gorm.DB) *MenuRepository { return &MenuRepository{db: db} }

func (r *MenuRepository) CreateCategory(ctx context.Context, c *models.Category) error {
	return translate(r.db.WithContext(ctx).Omit(clause.Associations).Create(c).Error)
}

func (r *MenuRepository) FindCategoryByID(ctx context.Context, id uuid.UUID) (*models.Category, error) {
	var c models.Category
	if err := r.db.WithContext(ctx).First(&c, "id = ?", id).Error; err != nil {
		return nil, translate(err)
	}
	return &c, nil
}

func (r *MenuRepository) ListCategories(ctx context.Context, restaurantID uuid.UUID, onlyActive bool) ([]models.Category, error) {
	q := r.db.WithContext(ctx).Where("restaurant_id = ?", restaurantID).Order("sort_order ASC, name ASC")
	if onlyActive {
		q = q.Where("is_active = ?", true)
	}
	var cats []models.Category
	err := q.Find(&cats).Error
	return cats, translate(err)
}

func (r *MenuRepository) UpdateCategory(ctx context.Context, c *models.Category) error {
	return translate(r.db.WithContext(ctx).Omit(clause.Associations).Save(c).Error)
}

func (r *MenuRepository) DeleteCategory(ctx context.Context, id uuid.UUID) error {
	res := r.db.WithContext(ctx).Delete(&models.Category{}, "id = ?", id)
	if res.Error != nil {
		return translate(res.Error)
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *MenuRepository) CountProductsInCategory(ctx context.Context, categoryID uuid.UUID) (int64, error) {
	var n int64
	err := r.db.WithContext(ctx).Model(&models.Product{}).Where("category_id = ?", categoryID).Count(&n).Error
	return n, translate(err)
}

func (r *MenuRepository) CreateProduct(ctx context.Context, p *models.Product) error {
	return translate(r.db.WithContext(ctx).Omit(clause.Associations).Create(p).Error)
}

func (r *MenuRepository) FindProductByID(ctx context.Context, id uuid.UUID) (*models.Product, error) {
	var p models.Product
	if err := r.db.WithContext(ctx).First(&p, "id = ?", id).Error; err != nil {
		return nil, translate(err)
	}
	return &p, nil
}

func (r *MenuRepository) ListProducts(ctx context.Context, restaurantID uuid.UUID, f ProductFilter) ([]models.Product, int64, error) {
	q := r.db.WithContext(ctx).Model(&models.Product{}).Where("restaurant_id = ?", restaurantID)
	if f.CategoryID != nil {
		q = q.Where("category_id = ?", *f.CategoryID)
	}
	if f.OnlyAvailable != nil {
		q = q.Where("is_available = ?", *f.OnlyAvailable)
	}
	if f.Query != "" {
		q = q.Where("name ILIKE ?", "%"+f.Query+"%")
	}
	if f.OnlyActiveCategories {
		sub := r.db.Table("restaurant_category_links").
			Select("restaurant_category_id").
			Where("restaurant_id = ?", restaurantID)
		q = q.Where("category_id IN (?)", sub)
	}

	var total int64
	if err := q.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, translate(err)
	}
	var items []models.Product
	err := q.Order("name ASC").Offset(f.Offset).Limit(f.Limit).Find(&items).Error
	return items, total, translate(err)
}

func (r *MenuRepository) ListMenuProducts(ctx context.Context, restaurantID uuid.UUID, onlyAvailable bool) ([]models.Product, error) {
	q := r.db.WithContext(ctx).
		Where("restaurant_id = ?", restaurantID).
		Where("category_id IN (?)",
			r.db.Table("restaurant_category_links").
				Select("restaurant_category_id").
				Where("restaurant_id = ?", restaurantID),
		)
	if onlyAvailable {
		q = q.Where("is_available = ?", true)
	}
	var products []models.Product
	err := q.Order("name ASC").Find(&products).Error
	return products, translate(err)
}

func (r *MenuRepository) UpdateProduct(ctx context.Context, p *models.Product) error {
	return translate(r.db.WithContext(ctx).Omit(clause.Associations).Save(p).Error)
}

func (r *MenuRepository) DeleteProduct(ctx context.Context, id uuid.UUID) error {
	res := r.db.WithContext(ctx).Delete(&models.Product{}, "id = ?", id)
	if res.Error != nil {
		return translate(res.Error)
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

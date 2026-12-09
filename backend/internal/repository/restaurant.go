package repository

import (
	"context"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type RestaurantFilter struct {
	City       string
	Area       string
	Query      string
	CategoryID *uuid.UUID
	IsOpen     *bool
	Status     string
	OwnerID    *uuid.UUID
	Offset     int
	Limit      int
}

type RestaurantRepository struct{ db *gorm.DB }

func NewRestaurantRepository(db *gorm.DB) *RestaurantRepository {
	return &RestaurantRepository{db: db}
}

func (r *RestaurantRepository) Create(ctx context.Context, rest *models.Restaurant, categoryIDs []uuid.UUID) error {
	return translate(r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var owner models.User
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).First(&owner, "id = ?", rest.OwnerID).Error; err != nil {
			return err
		}
		var count int64
		if err := tx.Model(&models.Restaurant{}).Where("owner_id = ?", rest.OwnerID).Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return ErrOwnerHasRestaurant
		}
		if err := tx.Omit(clause.Associations).Create(rest).Error; err != nil {
			return err
		}
		if len(categoryIDs) == 0 {
			return nil
		}
		return syncCategories(tx, rest, categoryIDs)
	}))
}

func (r *RestaurantRepository) FindByID(ctx context.Context, id uuid.UUID) (*models.Restaurant, error) {
	var rest models.Restaurant
	err := r.db.WithContext(ctx).Preload("RestaurantCategories").First(&rest, "id = ?", id).Error
	if err != nil {
		return nil, translate(err)
	}
	return &rest, nil
}

func (r *RestaurantRepository) FindPrimaryByOwner(ctx context.Context, ownerID uuid.UUID) (*models.Restaurant, error) {
	var rest models.Restaurant
	err := r.db.WithContext(ctx).
		Preload("RestaurantCategories").
		Where("owner_id = ?", ownerID).
		Order("created_at ASC, id ASC").
		First(&rest).Error
	if err != nil {
		return nil, translate(err)
	}
	return &rest, nil
}

func (r *RestaurantRepository) List(ctx context.Context, f RestaurantFilter) ([]models.Restaurant, int64, error) {
	q := r.db.WithContext(ctx).Model(&models.Restaurant{})
	if f.Status != "" {
		q = q.Where("status = ?", f.Status)
	}
	if f.OwnerID != nil {
		q = q.Where("owner_id = ?", *f.OwnerID)
	}
	if f.City != "" {
		q = q.Where("LOWER(city) = LOWER(?)", f.City)
	}
	if f.Area != "" {
		q = q.Where("LOWER(area) = LOWER(?)", f.Area)
	}
	if f.Query != "" {
		q = q.Where("name ILIKE ?", "%"+f.Query+"%")
	}
	if f.IsOpen != nil {
		q = q.Where("is_open = ?", *f.IsOpen)
	}
	if f.CategoryID != nil {
		sub := r.db.Table("restaurant_category_links").
			Select("restaurant_id").
			Where("restaurant_category_id = ?", *f.CategoryID)
		q = q.Where("restaurants.id IN (?)", sub)
	}

	var total int64
	if err := q.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, translate(err)
	}
	var items []models.Restaurant
	query := q.Preload("RestaurantCategories").Order("created_at DESC")
	if f.Limit > 0 {
		query = query.Offset(f.Offset).Limit(f.Limit)
	}
	err := query.Find(&items).Error
	return items, total, translate(err)
}

func (r *RestaurantRepository) Update(ctx context.Context, rest *models.Restaurant, categoryIDs []uuid.UUID) error {
	return translate(r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Save(rest).Error; err != nil {
			return err
		}
		if categoryIDs == nil {
			return nil
		}
		return syncCategories(tx, rest, categoryIDs)
	}))
}

func (r *RestaurantRepository) Delete(ctx context.Context, id uuid.UUID) error {
	res := r.db.WithContext(ctx).Delete(&models.Restaurant{}, "id = ?", id)
	if res.Error != nil {
		return translate(res.Error)
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func syncCategories(tx *gorm.DB, rest *models.Restaurant, ids []uuid.UUID) error {
	unique := make(map[uuid.UUID]struct{}, len(ids))
	for _, id := range ids {
		unique[id] = struct{}{}
	}
	cats := []models.RestaurantCategory{}
	if len(unique) > 0 {
		list := make([]uuid.UUID, 0, len(unique))
		for id := range unique {
			list = append(list, id)
		}
		if err := tx.Where("id IN ?", list).Find(&cats).Error; err != nil {
			return err
		}
		if len(cats) != len(unique) {
			return ErrUnknownCategory
		}
	}
	return tx.Model(rest).Association("RestaurantCategories").Replace(cats)
}

func (r *RestaurantRepository) ListCategories(ctx context.Context) ([]models.RestaurantCategory, error) {
	var cats []models.RestaurantCategory
	err := r.db.WithContext(ctx).Order("name ASC").Find(&cats).Error
	return cats, translate(err)
}

func (r *RestaurantRepository) CreateCategory(ctx context.Context, c *models.RestaurantCategory) error {
	return translate(r.db.WithContext(ctx).Omit(clause.Associations).Create(c).Error)
}

func (r *RestaurantRepository) DeleteCategory(ctx context.Context, id uuid.UUID) error {
	return translate(r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("DELETE FROM restaurant_category_links WHERE restaurant_category_id = ?", id).Error; err != nil {
			return err
		}
		res := tx.Delete(&models.RestaurantCategory{}, "id = ?", id)
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrNotFound
		}
		return nil
	}))
}

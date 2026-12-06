package repository

import (
	"context"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type CartRepository struct{ db *gorm.DB }

func NewCartRepository(db *gorm.DB) *CartRepository { return &CartRepository{db: db} }

func (r *CartRepository) FindCartByCustomer(ctx context.Context, customerID uuid.UUID) (*models.Cart, error) {
	var cart models.Cart
	err := r.db.WithContext(ctx).
		Preload("Restaurant").
		Preload("Items.Product").
		First(&cart, "customer_id = ?", customerID).Error
	if err != nil {
		return nil, translate(err)
	}
	return &cart, nil
}

func (r *CartRepository) CreateCart(ctx context.Context, cart *models.Cart) error {
	return translate(r.db.WithContext(ctx).Omit(clause.Associations).Create(cart).Error)
}

func (r *CartRepository) UpdateCartRestaurant(ctx context.Context, cartID, restaurantID uuid.UUID) error {
	return translate(r.db.WithContext(ctx).
		Model(&models.Cart{}).
		Where("id = ?", cartID).
		Update("restaurant_id", restaurantID).Error)
}

func (r *CartRepository) FindItemByID(ctx context.Context, id uuid.UUID) (*models.CartItem, error) {
	var item models.CartItem
	err := r.db.WithContext(ctx).Preload("Cart").First(&item, "id = ?", id).Error
	if err != nil {
		return nil, translate(err)
	}
	return &item, nil
}

func (r *CartRepository) UpsertItem(ctx context.Context, item *models.CartItem) error {
	return translate(r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing models.CartItem
		err := tx.First(&existing, "cart_id = ? AND product_id = ?", item.CartID, item.ProductID).Error
		if err == nil {
			existing.Quantity += item.Quantity
			existing.UnitPrice = item.UnitPrice
			existing.Note = item.Note
			return tx.Omit(clause.Associations).Save(&existing).Error
		}
		if err != gorm.ErrRecordNotFound {
			return err
		}
		return tx.Omit(clause.Associations).Create(item).Error
	}))
}

func (r *CartRepository) UpdateItem(ctx context.Context, item *models.CartItem) error {
	return translate(r.db.WithContext(ctx).Omit(clause.Associations).Save(item).Error)
}

func (r *CartRepository) DeleteItem(ctx context.Context, id uuid.UUID) error {
	res := r.db.WithContext(ctx).Delete(&models.CartItem{}, "id = ?", id)
	if res.Error != nil {
		return translate(res.Error)
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func (r *CartRepository) DeleteCart(ctx context.Context, id uuid.UUID) error {
	res := r.db.WithContext(ctx).Delete(&models.Cart{}, "id = ?", id)
	if res.Error != nil {
		return translate(res.Error)
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

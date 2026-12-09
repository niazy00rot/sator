package repository

import (
	"context"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type OrderFilter struct {
	CustomerID    *uuid.UUID
	RestaurantIDs []uuid.UUID
	DeliveryManID *uuid.UUID
	Status        string
	Offset        int
	Limit         int
}

type OrderRepository struct{ db *gorm.DB }

func NewOrderRepository(db *gorm.DB) *OrderRepository { return &OrderRepository{db: db} }

func (r *OrderRepository) CreateOrder(ctx context.Context, order *models.Order, items []models.OrderItem) error {
	return translate(r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Create(order).Error; err != nil {
			return err
		}
		for i := range items {
			items[i].OrderID = order.ID
			if err := tx.Omit(clause.Associations).Create(&items[i]).Error; err != nil {
				return err
			}
		}
		delivery := &models.Delivery{OrderID: order.ID, Status: models.DeliveryStatusPending}
		if err := tx.Omit(clause.Associations).Create(delivery).Error; err != nil {
			return err
		}
		order.Items = items
		order.Delivery = delivery
		return nil
	}))
}

func (r *OrderRepository) Checkout(ctx context.Context, cartID uuid.UUID, order *models.Order, items []models.OrderItem) error {
	return translate(r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Create(order).Error; err != nil {
			return err
		}
		for i := range items {
			items[i].OrderID = order.ID
			if err := tx.Omit(clause.Associations).Create(&items[i]).Error; err != nil {
				return err
			}
		}
		delivery := &models.Delivery{OrderID: order.ID, Status: models.DeliveryStatusPending}
		if err := tx.Omit(clause.Associations).Create(delivery).Error; err != nil {
			return err
		}
		order.Items = items
		order.Delivery = delivery
		if err := tx.Delete(&models.Cart{}, "id = ?", cartID).Error; err != nil {
			return err
		}
		return nil
	}))
}

func (r *OrderRepository) FindOrderByID(ctx context.Context, id uuid.UUID) (*models.Order, error) {
	var order models.Order
	err := r.db.WithContext(ctx).
		Preload("Items").
		Preload("Restaurant").
		Preload("Delivery").
		First(&order, "id = ?", id).Error
	if err != nil {
		return nil, translate(err)
	}
	return &order, nil
}

func (r *OrderRepository) ListOrders(ctx context.Context, f OrderFilter) ([]models.Order, int64, error) {
	q := r.db.WithContext(ctx).Model(&models.Order{})
	if f.CustomerID != nil {
		q = q.Where("customer_id = ?", *f.CustomerID)
	}
	if len(f.RestaurantIDs) > 0 {
		q = q.Where("restaurant_id IN ?", f.RestaurantIDs)
	}
	if f.DeliveryManID != nil {
		q = q.Where("delivery_man_id = ?", *f.DeliveryManID)
	}
	if f.Status != "" {
		q = q.Where("status = ?", f.Status)
	}

	var total int64
	if err := q.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, translate(err)
	}
	var items []models.Order
	err := q.Preload("Items").Preload("Delivery").
		Order("created_at DESC").Offset(f.Offset).Limit(f.Limit).Find(&items).Error
	return items, total, translate(err)
}

func (r *OrderRepository) UpdateOrder(ctx context.Context, order *models.Order) error {
	return translate(r.db.WithContext(ctx).Omit(clause.Associations).Save(order).Error)
}

func (r *OrderRepository) UpdateOrderWithDelivery(ctx context.Context, order *models.Order, delivery *models.Delivery) error {
	return translate(r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Save(order).Error; err != nil {
			return err
		}
		if delivery != nil {
			return tx.Omit(clause.Associations).Save(delivery).Error
		}
		return nil
	}))
}

func (r *OrderRepository) UpdateDeliveryWithOrder(ctx context.Context, delivery *models.Delivery, order *models.Order) error {
	return translate(r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Omit(clause.Associations).Save(delivery).Error; err != nil {
			return err
		}
		if order != nil {
			return tx.Omit(clause.Associations).Save(order).Error
		}
		return nil
	}))
}

func (r *OrderRepository) FindDeliveryByID(ctx context.Context, id uuid.UUID) (*models.Delivery, error) {
	var delivery models.Delivery
	err := r.db.WithContext(ctx).
		Preload("Order").
		Preload("Order.Restaurant").
		First(&delivery, "id = ?", id).Error
	if err != nil {
		return nil, translate(err)
	}
	return &delivery, nil
}

func (r *OrderRepository) FindDeliveryByOrderID(ctx context.Context, orderID uuid.UUID) (*models.Delivery, error) {
	var delivery models.Delivery
	err := r.db.WithContext(ctx).First(&delivery, "order_id = ?", orderID).Error
	if err != nil {
		return nil, translate(err)
	}
	return &delivery, nil
}

func (r *OrderRepository) ListAssignedDeliveries(ctx context.Context, deliveryManID uuid.UUID, offset, limit int) ([]models.Delivery, int64, error) {
	q := r.db.WithContext(ctx).Model(&models.Delivery{}).Where("delivery_man_id = ?", deliveryManID)
	var total int64
	if err := q.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, translate(err)
	}
	var items []models.Delivery
	err := q.Preload("Order").Order("created_at DESC").Offset(offset).Limit(limit).Find(&items).Error
	return items, total, translate(err)
}

func (r *OrderRepository) FindUserWithRole(ctx context.Context, id uuid.UUID) (*models.User, error) {
	var user models.User
	err := r.db.WithContext(ctx).Preload("Role").First(&user, "id = ?", id).Error
	if err != nil {
		return nil, translate(err)
	}
	return &user, nil
}

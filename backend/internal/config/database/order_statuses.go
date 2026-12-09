package database

import (
	"fmt"
	"strings"

	"sator.local/backend/internal/models"

	"gorm.io/gorm"
)

func NormalizeOrderStatuses(db *gorm.DB) error {
	const orderStatusCase = `CASE lower(status)
		WHEN 'pending' THEN 'PENDING'
		WHEN 'confirmed' THEN 'ASSIGNED'
		WHEN 'preparing' THEN 'ASSIGNED'
		WHEN 'ready' THEN 'ASSIGNED'
		WHEN 'assigned' THEN 'ASSIGNED'
		WHEN 'picked_up' THEN 'PICKED_UP'
		WHEN 'on_the_way' THEN 'PICKED_UP'
		WHEN 'delivered' THEN 'DELIVERED'
		WHEN 'cancelled' THEN 'CANCELLED'
		ELSE upper(status)
	END`
	const deliveryStatusCase = `CASE lower(status)
		WHEN 'pending' THEN 'PENDING'
		WHEN 'confirmed' THEN 'ASSIGNED'
		WHEN 'preparing' THEN 'ASSIGNED'
		WHEN 'ready' THEN 'ASSIGNED'
		WHEN 'assigned' THEN 'ASSIGNED'
		WHEN 'picked_up' THEN 'PICKED_UP'
		WHEN 'on_the_way' THEN 'PICKED_UP'
		WHEN 'delivered' THEN 'DELIVERED'
		WHEN 'cancelled' THEN 'CANCELLED'
		ELSE upper(status)
	END`

	return db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec("UPDATE orders SET status = " + orderStatusCase + " WHERE status IS DISTINCT FROM " + orderStatusCase).Error; err != nil {
			return fmt.Errorf("normalize orders: %w", err)
		}
		if err := tx.Exec("UPDATE deliveries SET status = " + deliveryStatusCase + " WHERE status IS DISTINCT FROM " + deliveryStatusCase).Error; err != nil {
			return fmt.Errorf("normalize deliveries: %w", err)
		}
		orderStatuses := []string{
			models.OrderStatusPending,
			models.OrderStatusAssigned,
			models.OrderStatusPickedUp,
			models.OrderStatusDelivered,
			models.OrderStatusCancelled,
		}
		var invalidOrders int64
		if err := tx.Model(&models.Order{}).Where("status NOT IN ?", orderStatuses).Count(&invalidOrders).Error; err != nil {
			return fmt.Errorf("validate normalized orders: %w", err)
		}
		if invalidOrders != 0 {
			return fmt.Errorf("normalize orders: found %d unsupported statuses", invalidOrders)
		}
		var invalidDeliveries int64
		if err := tx.Model(&models.Delivery{}).Where("status NOT IN ?", orderStatuses).Count(&invalidDeliveries).Error; err != nil {
			return fmt.Errorf("validate normalized deliveries: %w", err)
		}
		if invalidDeliveries != 0 {
			return fmt.Errorf("normalize deliveries: found %d unsupported statuses", invalidDeliveries)
		}
		for _, table := range []string{"orders", "deliveries"} {
			if err := normalizeStatusDefault(tx, table); err != nil {
				return fmt.Errorf("update %s status default: %w", table, err)
			}
		}
		return nil
	})
}

func normalizeStatusDefault(tx *gorm.DB, table string) error {
	var currentDefault string
	if err := tx.Raw(`SELECT COALESCE(column_default, '')
		FROM information_schema.columns
		WHERE table_schema = current_schema() AND table_name = ? AND column_name = 'status'`, table).
		Row().Scan(&currentDefault); err != nil {
		return fmt.Errorf("read current default: %w", err)
	}
	if strings.Contains(currentDefault, "'PENDING'") {
		return nil
	}
	return tx.Exec("ALTER TABLE " + table + " ALTER COLUMN status SET DEFAULT 'PENDING'").Error
}

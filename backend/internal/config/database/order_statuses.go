package database

import (
	"fmt"
	"strings"

	"sator.local/backend/internal/models"

	"gorm.io/gorm"
)

// NormalizeOrderStatuses folds legacy delivery state into the order status and removes the duplicate column.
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

	return db.Transaction(func(tx *gorm.DB) error {
		var hasLegacyDeliveryStatus bool
		if err := tx.Raw(`SELECT EXISTS (
			SELECT 1 FROM information_schema.columns
			WHERE table_schema = current_schema()
				AND table_name = 'deliveries'
				AND column_name = 'status'
		)`).Scan(&hasLegacyDeliveryStatus).Error; err != nil {
			return fmt.Errorf("check legacy delivery status column: %w", err)
		}
		if hasLegacyDeliveryStatus {
			legacyDeliveryStatusValues := []string{
				"pending", "assigned", "picked_up", "on_the_way", "delivered", "cancelled",
			}
			var invalidDeliveries int64
			if err := tx.Table("deliveries").Where("lower(status) NOT IN ?", legacyDeliveryStatusValues).Count(&invalidDeliveries).Error; err != nil {
				return fmt.Errorf("validate legacy delivery statuses: %w", err)
			}
			if invalidDeliveries != 0 {
				return fmt.Errorf("migrate deliveries: found %d unsupported statuses", invalidDeliveries)
			}
		}

		if err := tx.Exec("UPDATE orders SET status = " + orderStatusCase + " WHERE status IS DISTINCT FROM " + orderStatusCase).Error; err != nil {
			return fmt.Errorf("normalize orders: %w", err)
		}
		if hasLegacyDeliveryStatus {
			const promoteOrderStatus = `CASE
				WHEN lower(deliveries.status) = 'cancelled'
					AND orders.status NOT IN ('CANCELLED', 'DELIVERED') THEN 'CANCELLED'
				WHEN lower(deliveries.status) = 'delivered'
					AND orders.status <> 'CANCELLED' THEN 'DELIVERED'
				WHEN lower(deliveries.status) IN ('picked_up', 'on_the_way')
					AND orders.status IN ('PENDING', 'ASSIGNED') THEN 'PICKED_UP'
				WHEN (lower(deliveries.status) = 'assigned' OR deliveries.delivery_man_id IS NOT NULL)
					AND orders.status = 'PENDING' THEN 'ASSIGNED'
				ELSE orders.status
			END`
			if err := tx.Exec(`UPDATE orders
				SET status = ` + promoteOrderStatus + `
				FROM deliveries
				WHERE deliveries.order_id = orders.id`).Error; err != nil {
				return fmt.Errorf("merge legacy delivery statuses into orders: %w", err)
			}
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
		if err := normalizeOrderStatusDefault(tx); err != nil {
			return fmt.Errorf("update orders status default: %w", err)
		}
		if hasLegacyDeliveryStatus {
			if err := tx.Exec("ALTER TABLE deliveries DROP COLUMN status").Error; err != nil {
				return fmt.Errorf("remove legacy delivery status: %w", err)
			}
		}
		return nil
	})
}

func normalizeOrderStatusDefault(tx *gorm.DB) error {
	var currentDefault string
	if err := tx.Raw(`SELECT COALESCE(column_default, '')
		FROM information_schema.columns
		WHERE table_schema = current_schema() AND table_name = 'orders' AND column_name = 'status'`).
		Row().Scan(&currentDefault); err != nil {
		return fmt.Errorf("read current default: %w", err)
	}
	if strings.Contains(currentDefault, "'PENDING'") {
		return nil
	}
	return tx.Exec("ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'PENDING'").Error
}

package dto

import (
	"testing"

	"sator.local/backend/internal/models"
)

func TestNewOrderResponseIncludesPendingDeliveryStatus(t *testing.T) {
	order := &models.Order{
		Status:   models.OrderStatusPending,
		Delivery: &models.Delivery{Status: models.DeliveryStatusPending},
	}

	response := NewOrderResponse(order)
	if response.Status != models.OrderStatusPending {
		t.Fatalf("order status = %q, want %s", response.Status, models.OrderStatusPending)
	}
	if response.DeliveryStatus != models.DeliveryStatusPending {
		t.Fatalf("delivery status = %q, want %s", response.DeliveryStatus, models.DeliveryStatusPending)
	}
}

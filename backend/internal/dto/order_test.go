package dto

import (
	"testing"

	"sator.local/backend/internal/models"
)

func TestNewOrderResponseIncludesPendingDeliveryStatus(t *testing.T) {
	order := &models.Order{
		Status:   "pending",
		Delivery: &models.Delivery{Status: "pending"},
	}

	response := NewOrderResponse(order)
	if response.Status != "pending" {
		t.Fatalf("order status = %q, want pending", response.Status)
	}
	if response.DeliveryStatus != "pending" {
		t.Fatalf("delivery status = %q, want pending", response.DeliveryStatus)
	}
}

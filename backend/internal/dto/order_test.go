package dto

import (
	"encoding/json"
	"strings"
	"testing"

	"sator.local/backend/internal/models"
)

func TestNewOrderResponseIncludesUnifiedStatus(t *testing.T) {
	order := &models.Order{
		Status: models.OrderStatusPending,
	}

	response := NewOrderResponse(order)
	if response.Status != models.OrderStatusPending {
		t.Fatalf("order status = %q, want %s", response.Status, models.OrderStatusPending)
	}
	encodedOrder, err := json.Marshal(response)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(encodedOrder), `"delivery_status"`) {
		t.Fatalf("order response contains a duplicate delivery status: %s", encodedOrder)
	}

	encodedDelivery, err := json.Marshal(NewDeliveryResponse(&models.Delivery{}))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(encodedDelivery), `"status"`) {
		t.Fatalf("delivery response contains a separate status: %s", encodedDelivery)
	}
}

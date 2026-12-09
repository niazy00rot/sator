package service

import "testing"

func TestOrderTransitionsUseUnifiedStatuses(t *testing.T) {
	tests := []struct {
		from string
		to   string
		want bool
	}{
		{OrderStatusPending, OrderStatusAssigned, true},
		{OrderStatusAssigned, OrderStatusPickedUp, true},
		{OrderStatusPickedUp, OrderStatusDelivered, true},
		{OrderStatusPending, OrderStatusCancelled, true},
		{OrderStatusAssigned, OrderStatusCancelled, true},
		{OrderStatusPending, "CONFIRMED", false},
		{OrderStatusAssigned, "ON_THE_WAY", false},
	}

	for _, test := range tests {
		if got := isOrderTransitionAllowed(test.from, test.to); got != test.want {
			t.Errorf("isOrderTransitionAllowed(%q, %q) = %t, want %t", test.from, test.to, got, test.want)
		}
	}
}

func TestDeliveryProgressOnlyAllowsPickupAndDelivery(t *testing.T) {
	tests := []struct {
		status string
		want   bool
	}{
		{OrderStatusPickedUp, true},
		{OrderStatusDelivered, true},
		{OrderStatusPending, false},
		{OrderStatusAssigned, false},
		{OrderStatusCancelled, false},
	}

	for _, test := range tests {
		if got := isDeliveryProgressStatus(test.status); got != test.want {
			t.Errorf("isDeliveryProgressStatus(%q) = %t, want %t", test.status, got, test.want)
		}
	}
}

func TestOrderStatusFilterAcceptsOnlyUnifiedStatuses(t *testing.T) {
	for _, status := range []string{
		"",
		OrderStatusPending,
		OrderStatusAssigned,
		OrderStatusPickedUp,
		OrderStatusDelivered,
		OrderStatusCancelled,
	} {
		if err := validateOrderStatusFilter(status); err != nil {
			t.Errorf("validateOrderStatusFilter(%q): %v", status, err)
		}
	}

	for _, status := range []string{"pending", "confirmed", "preparing", "ready", "picked_up"} {
		if err := validateOrderStatusFilter(status); err == nil {
			t.Errorf("validateOrderStatusFilter(%q) unexpectedly succeeded", status)
		}
	}
}

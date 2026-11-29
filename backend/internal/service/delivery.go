package service

import (
	"context"
	"fmt"
	"time"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"

	"github.com/google/uuid"
)

const (
	DeliveryStatusPending   = "pending"
	DeliveryStatusAssigned  = "assigned"
	DeliveryStatusPickedUp  = "picked_up"
	DeliveryStatusOnTheWay  = "on_the_way"
	DeliveryStatusDelivered = "delivered"
	DeliveryStatusCancelled = "cancelled"
)

// deliveryTransitions lists the only legal next statuses for each delivery status.
var deliveryTransitions = map[string][]string{
	DeliveryStatusPending:   {DeliveryStatusAssigned, DeliveryStatusCancelled},
	DeliveryStatusAssigned:  {DeliveryStatusPickedUp, DeliveryStatusCancelled},
	DeliveryStatusPickedUp:  {DeliveryStatusOnTheWay},
	DeliveryStatusOnTheWay:  {DeliveryStatusDelivered},
	DeliveryStatusDelivered: {},
	DeliveryStatusCancelled: {},
}

func isDeliveryTransitionAllowed(from, to string) bool {
	for _, next := range deliveryTransitions[from] {
		if next == to {
			return true
		}
	}
	return false
}

type DeliveryService struct {
	orders *repository.OrderRepository
}

func NewDeliveryService(orders *repository.OrderRepository) *DeliveryService {
	return &DeliveryService{orders: orders}
}

func (s *DeliveryService) get(ctx context.Context, id uuid.UUID) (*models.Delivery, error) {
	d, err := s.orders.FindDeliveryByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return d, nil
}

// canViewDelivery: admin, the assigned delivery man, or the restaurant owner.
func canViewDelivery(actor *Actor, d *models.Delivery) bool {
	if actor == nil {
		return false
	}
	if actor.IsAdmin {
		return true
	}
	if d.DeliveryManID != nil && *d.DeliveryManID == actor.UserID {
		return true
	}
	return d.Order.Restaurant.OwnerID == actor.UserID
}

func (s *DeliveryService) GetDelivery(ctx context.Context, id uuid.UUID, actor Actor) (*models.Delivery, error) {
	d, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	if !canViewDelivery(&actor, d) {
		return nil, ErrForbidden
	}
	return d, nil
}

func (s *DeliveryService) ListAssigned(ctx context.Context, actor Actor, p dto.Pagination) ([]models.Delivery, int64, error) {
	items, total, err := s.orders.ListAssignedDeliveries(ctx, actor.UserID, p.Offset(), p.PageSize)
	return items, total, mapRepoErr(err)
}

// UpdateStatus moves the delivery along its flow. Only the assigned delivery
// man (or an admin) may do it. Picking up / delivering a delivery moves the
// order status with it, in one transaction.
func (s *DeliveryService) UpdateStatus(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateDeliveryStatusRequest) (*models.Delivery, error) {
	d, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	isAssignedDriver := d.DeliveryManID != nil && *d.DeliveryManID == actor.UserID
	if !actor.IsAdmin && !isAssignedDriver {
		return nil, ErrForbidden
	}
	// Assignment is not done here: it goes through POST /orders/:id/assign-delivery.
	if req.Status == DeliveryStatusAssigned {
		return nil, fmt.Errorf("%w: assign a delivery man through the order assignment endpoint", ErrInvalidInput)
	}
	if !isDeliveryTransitionAllowed(d.Status, req.Status) {
		return nil, fmt.Errorf("%w: cannot move delivery from %s to %s", ErrConflict, d.Status, req.Status)
	}
	now := time.Now()
	d.Status = req.Status
	var order *models.Order
	switch req.Status {
	case DeliveryStatusPickedUp:
		d.PickedUpAt = &now
		o := d.Order
		o.Status = OrderStatusPickedUp
		order = &o
	case DeliveryStatusDelivered:
		d.DeliveredAt = &now
		o := d.Order
		o.Status = OrderStatusDelivered
		order = &o
	}
	if err := s.orders.UpdateDeliveryWithOrder(ctx, d, order); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

// UpdateLocation records the driver's current position. Only the assigned
// delivery man may do it, and only while the delivery is in progress.
func (s *DeliveryService) UpdateLocation(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateDeliveryLocationRequest) (*models.Delivery, error) {
	d, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	if d.DeliveryManID == nil || *d.DeliveryManID != actor.UserID {
		return nil, ErrForbidden
	}
	if d.Status != DeliveryStatusPickedUp && d.Status != DeliveryStatusOnTheWay {
		return nil, fmt.Errorf("%w: location can only be updated while the delivery is picked up or on the way (current status: %s)", ErrConflict, d.Status)
	}
	d.CurrentLatitude = req.Latitude
	d.CurrentLongitude = req.Longitude
	if err := s.orders.UpdateDeliveryWithOrder(ctx, d, nil); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

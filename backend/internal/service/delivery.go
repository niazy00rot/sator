package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"

	"github.com/google/uuid"
)

const (
	DeliveryStatusPending   = models.DeliveryStatusPending
	DeliveryStatusAssigned  = models.DeliveryStatusAssigned
	DeliveryStatusPickedUp  = models.DeliveryStatusPickedUp
	DeliveryStatusDelivered = models.DeliveryStatusDelivered
	DeliveryStatusCancelled = models.DeliveryStatusCancelled
)

var deliveryTransitions = map[string][]string{
	DeliveryStatusPending:   {DeliveryStatusAssigned, DeliveryStatusCancelled},
	DeliveryStatusAssigned:  {DeliveryStatusPickedUp, DeliveryStatusCancelled},
	DeliveryStatusPickedUp:  {DeliveryStatusDelivered},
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
	orders      *repository.OrderRepository
	restaurants *repository.RestaurantRepository
}

func NewDeliveryService(orders *repository.OrderRepository, restaurants *repository.RestaurantRepository) *DeliveryService {
	return &DeliveryService{orders: orders, restaurants: restaurants}
}

func (s *DeliveryService) get(ctx context.Context, id uuid.UUID) (*models.Delivery, error) {
	d, err := s.orders.FindDeliveryByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return d, nil
}

func (s *DeliveryService) canView(ctx context.Context, actor *Actor, d *models.Delivery) (bool, error) {
	if actor == nil {
		return false, nil
	}
	if actor.IsAdmin {
		return true, nil
	}
	if d.DeliveryManID != nil && *d.DeliveryManID == actor.UserID {
		return true, nil
	}
	if d.Order.Restaurant.OwnerID != actor.UserID {
		return false, nil
	}
	restaurant, err := s.restaurants.FindPrimaryByOwner(ctx, actor.UserID)
	if errors.Is(err, repository.ErrNotFound) {
		return false, nil
	}
	if err != nil {
		return false, mapRepoErr(err)
	}
	return restaurant.ID == d.Order.RestaurantID, nil
}

func (s *DeliveryService) GetDelivery(ctx context.Context, id uuid.UUID, actor Actor) (*models.Delivery, error) {
	d, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	canView, err := s.canView(ctx, &actor, d)
	if err != nil {
		return nil, err
	}
	if !canView {
		return nil, ErrForbidden
	}
	return d, nil
}

func (s *DeliveryService) ListAssigned(ctx context.Context, actor Actor, p dto.Pagination) ([]models.Delivery, int64, error) {
	items, total, err := s.orders.ListAssignedDeliveries(ctx, actor.UserID, p.Offset(), p.PageSize)
	return items, total, mapRepoErr(err)
}

func (s *DeliveryService) UpdateStatus(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateDeliveryStatusRequest) (*models.Delivery, error) {
	d, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	isAssignedDriver := d.DeliveryManID != nil && *d.DeliveryManID == actor.UserID
	if !actor.IsAdmin && !isAssignedDriver {
		return nil, ErrForbidden
	}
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
	case DeliveryStatusCancelled:
		o := d.Order
		o.Status = OrderStatusCancelled
		o.CancelledAt = &now
		order = &o
	}
	if err := s.orders.UpdateDeliveryWithOrder(ctx, d, order); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

func (s *DeliveryService) UpdateLocation(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateDeliveryLocationRequest) (*models.Delivery, error) {
	d, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	if d.DeliveryManID == nil || *d.DeliveryManID != actor.UserID {
		return nil, ErrForbidden
	}
	if d.Status != DeliveryStatusPickedUp {
		return nil, fmt.Errorf("%w: location can only be updated while the delivery is picked up (current status: %s)", ErrConflict, d.Status)
	}
	d.CurrentLatitude = req.Latitude
	d.CurrentLongitude = req.Longitude
	if err := s.orders.UpdateDeliveryWithOrder(ctx, d, nil); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

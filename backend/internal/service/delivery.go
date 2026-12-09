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

func (s *DeliveryService) ListAvailableOrders(ctx context.Context, p dto.Pagination) ([]models.Order, int64, error) {
	items, total, err := s.orders.ListAvailableOrders(ctx, p.Offset(), p.PageSize)
	return items, total, mapRepoErr(err)
}

func (s *DeliveryService) ClaimOrder(ctx context.Context, id uuid.UUID, actor Actor) (*models.Order, error) {
	driver, err := s.orders.FindUserWithRole(ctx, actor.UserID)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if driver.Role.Name != "delivery_man" {
		return nil, ErrForbidden
	}
	if err := s.orders.ClaimOrder(ctx, id, driver.ID, time.Now()); err != nil {
		return nil, mapRepoErr(err)
	}
	order, err := s.orders.FindOrderByID(ctx, id)
	return order, mapRepoErr(err)
}

func (s *DeliveryService) UpdateOrderProgress(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateOrderProgressRequest) (*models.Delivery, error) {
	if !isDeliveryProgressStatus(req.Status) {
		return nil, fmt.Errorf("%w: delivery drivers can only pick up or deliver an order", ErrInvalidInput)
	}
	d, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	isAssignedDriver := d.DeliveryManID != nil && *d.DeliveryManID == actor.UserID
	if !isAssignedDriver {
		return nil, ErrForbidden
	}
	if !isOrderTransitionAllowed(d.Order.Status, req.Status) {
		return nil, fmt.Errorf("%w: cannot move order from %s to %s", ErrConflict, d.Order.Status, req.Status)
	}
	now := time.Now()
	order := d.Order
	order.Status = req.Status
	switch req.Status {
	case OrderStatusPickedUp:
		d.PickedUpAt = &now
	case OrderStatusDelivered:
		d.DeliveredAt = &now
	}
	if err := s.orders.UpdateDeliveryWithOrder(ctx, d, &order); err != nil {
		return nil, mapRepoErr(err)
	}
	updatedOrder, err := s.orders.FindOrderByID(ctx, d.OrderID)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	d.Order = *updatedOrder
	return d, nil
}

func (s *DeliveryService) UpdateLocation(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateDeliveryLocationRequest) (*models.Delivery, error) {
	d, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	if d.DeliveryManID == nil || *d.DeliveryManID != actor.UserID {
		return nil, ErrForbidden
	}
	if d.Order.Status != OrderStatusPickedUp {
		return nil, fmt.Errorf("%w: location can only be updated while the order is picked up (current status: %s)", ErrConflict, d.Order.Status)
	}
	d.CurrentLatitude = req.Latitude
	d.CurrentLongitude = req.Longitude
	if err := s.orders.UpdateDeliveryWithOrder(ctx, d, nil); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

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
	OrderStatusPending   = models.OrderStatusPending
	OrderStatusAssigned  = models.OrderStatusAssigned
	OrderStatusPickedUp  = models.OrderStatusPickedUp
	OrderStatusDelivered = models.OrderStatusDelivered
	OrderStatusCancelled = models.OrderStatusCancelled

	PaymentStatusUnpaid   = "unpaid"
	PaymentStatusPaid     = "paid"
	PaymentStatusRefunded = "refunded"
)

var orderTransitions = map[string][]string{
	OrderStatusPending:   {OrderStatusAssigned, OrderStatusCancelled},
	OrderStatusAssigned:  {OrderStatusPickedUp, OrderStatusCancelled},
	OrderStatusPickedUp:  {OrderStatusDelivered},
	OrderStatusDelivered: {},
	OrderStatusCancelled: {},
}

func isOrderTransitionAllowed(from, to string) bool {
	for _, next := range orderTransitions[from] {
		if next == to {
			return true
		}
	}
	return false
}

func validateOrderStatusFilter(status string) error {
	switch status {
	case "", OrderStatusPending, OrderStatusAssigned, OrderStatusPickedUp, OrderStatusDelivered, OrderStatusCancelled:
		return nil
	default:
		return fmt.Errorf("%w: unsupported order status %q", ErrInvalidInput, status)
	}
}

type OrderService struct {
	orders      *repository.OrderRepository
	menu        *repository.MenuRepository
	restaurants *repository.RestaurantRepository
}

func NewOrderService(orders *repository.OrderRepository, menu *repository.MenuRepository, restaurants *repository.RestaurantRepository) *OrderService {
	return &OrderService{orders: orders, menu: menu, restaurants: restaurants}
}

func (s *OrderService) get(ctx context.Context, id uuid.UUID) (*models.Order, error) {
	o, err := s.orders.FindOrderByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return o, nil
}

func (s *OrderService) ownsPrimaryRestaurant(ctx context.Context, userID, restaurantID uuid.UUID) (bool, error) {
	restaurant, err := s.restaurants.FindPrimaryByOwner(ctx, userID)
	if errors.Is(err, repository.ErrNotFound) {
		return false, nil
	}
	if err != nil {
		return false, mapRepoErr(err)
	}
	return restaurant.ID == restaurantID, nil
}

func (s *OrderService) canViewOrder(ctx context.Context, actor *Actor, o *models.Order) (bool, error) {
	if actor == nil {
		return false, nil
	}
	if actor.IsAdmin || o.CustomerID == actor.UserID {
		return true, nil
	}
	if o.DeliveryManID != nil && *o.DeliveryManID == actor.UserID {
		return true, nil
	}
	if o.Restaurant.OwnerID != actor.UserID {
		return false, nil
	}
	return s.ownsPrimaryRestaurant(ctx, actor.UserID, o.RestaurantID)
}

func (s *OrderService) CreateOrder(ctx context.Context, actor Actor, req dto.CreateOrderRequest) (*models.Order, error) {
	if len(req.Items) == 0 {
		return nil, fmt.Errorf("%w: order must have at least one item", ErrInvalidInput)
	}
	first, err := s.menu.FindProductByID(ctx, req.Items[0].ProductID)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	restaurantID := first.RestaurantID
	for _, item := range req.Items[1:] {
		p, err := s.menu.FindProductByID(ctx, item.ProductID)
		if err != nil {
			return nil, mapRepoErr(err)
		}
		if p.RestaurantID != restaurantID {
			return nil, fmt.Errorf("%w: all items must be from the same restaurant", ErrInvalidInput)
		}
	}
	if _, err := orderableRestaurant(ctx, s.restaurants, restaurantID); err != nil {
		return nil, err
	}
	lines := make([]orderLine, 0, len(req.Items))
	for _, item := range req.Items {
		lines = append(lines, orderLine{ProductID: item.ProductID, Quantity: item.Quantity, Note: item.Note})
	}
	items, subtotal, err := buildOrderFromLines(ctx, s.menu, lines)
	if err != nil {
		return nil, err
	}
	order := newOrder(actor, restaurantID, subtotal,
		req.DeliveryCity, req.DeliveryArea, req.DeliveryStreet,
		req.DeliveryBuildingNumber, req.DeliveryLatitude, req.DeliveryLongitude,
		req.DeliveryPhone, req.Note)
	if err := s.orders.CreateOrder(ctx, order, items); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, order.ID)
}

func (s *OrderService) GetOrder(ctx context.Context, id uuid.UUID, actor Actor) (*models.Order, error) {
	o, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	canView, err := s.canViewOrder(ctx, &actor, o)
	if err != nil {
		return nil, err
	}
	if !canView {
		return nil, ErrForbidden
	}
	return o, nil
}

func (s *OrderService) ListMine(ctx context.Context, actor Actor, q dto.OrderListQuery) ([]models.Order, int64, error) {
	if err := validateOrderStatusFilter(q.Status); err != nil {
		return nil, 0, err
	}
	items, total, err := s.orders.ListOrders(ctx, repository.OrderFilter{
		CustomerID: &actor.UserID, Status: q.Status, Offset: q.Offset(), Limit: q.PageSize,
	})
	return items, total, mapRepoErr(err)
}

func (s *OrderService) ListRestaurantOrders(ctx context.Context, actor Actor, q dto.OrderListQuery) ([]models.Order, int64, error) {
	if err := validateOrderStatusFilter(q.Status); err != nil {
		return nil, 0, err
	}
	restaurant, err := s.restaurants.FindPrimaryByOwner(ctx, actor.UserID)
	if errors.Is(err, repository.ErrNotFound) {
		return []models.Order{}, 0, nil
	}
	if err != nil {
		return nil, 0, mapRepoErr(err)
	}
	ids := []uuid.UUID{restaurant.ID}
	if q.RestaurantID != "" {
		restaurantID, err := uuid.Parse(q.RestaurantID)
		if err != nil {
			return nil, 0, fmt.Errorf("%w: restaurant_id must be a UUID", ErrInvalidInput)
		}
		if restaurantID != restaurant.ID {
			return nil, 0, ErrForbidden
		}
		ids = []uuid.UUID{restaurantID}
	}
	items, total, err := s.orders.ListOrders(ctx, repository.OrderFilter{
		RestaurantIDs: ids, Status: q.Status, Offset: q.Offset(), Limit: q.PageSize,
	})
	return items, total, mapRepoErr(err)
}

func (s *OrderService) ListAll(ctx context.Context, actor Actor, q dto.OrderListQuery) ([]models.Order, int64, error) {
	if !actor.IsAdmin {
		return nil, 0, ErrForbidden
	}
	if err := validateOrderStatusFilter(q.Status); err != nil {
		return nil, 0, err
	}
	items, total, err := s.orders.ListOrders(ctx, repository.OrderFilter{
		Status: q.Status, Offset: q.Offset(), Limit: q.PageSize,
	})
	return items, total, mapRepoErr(err)
}

func (s *OrderService) Cancel(ctx context.Context, id uuid.UUID, actor Actor, req dto.CancelOrderRequest) (*models.Order, error) {
	o, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	ownsRestaurant, err := s.ownsPrimaryRestaurant(ctx, actor.UserID, o.RestaurantID)
	if err != nil {
		return nil, err
	}
	isOwner := o.CustomerID == actor.UserID || ownsRestaurant
	if !actor.IsAdmin && !isOwner {
		return nil, ErrForbidden
	}
	// Customers may cancel only before a delivery is assigned. Restaurant
	// owners and admins may also cancel an assigned order.
	isCustomerOnly := o.CustomerID == actor.UserID && !actor.IsAdmin && !ownsRestaurant
	if isCustomerOnly {
		if !isOrderTransitionAllowed(o.Status, OrderStatusCancelled) || o.Status != OrderStatusPending {
			return nil, fmt.Errorf("%w: a customer can only cancel a pending order (current status: %s)", ErrConflict, o.Status)
		}
	} else if !isOrderTransitionAllowed(o.Status, OrderStatusCancelled) {
		return nil, fmt.Errorf("%w: order in status %s can no longer be cancelled", ErrConflict, o.Status)
	}
	now := time.Now()
	o.Status = OrderStatusCancelled
	o.CancelledAt = &now
	o.CancelReason = req.Reason
	var delivery *models.Delivery
	if o.Delivery != nil && o.Delivery.Status != DeliveryStatusDelivered && o.Delivery.Status != DeliveryStatusCancelled {
		d := *o.Delivery
		d.Status = DeliveryStatusCancelled
		delivery = &d
	}
	if err := s.orders.UpdateOrderWithDelivery(ctx, o, delivery); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

func (s *OrderService) AssignDelivery(ctx context.Context, id uuid.UUID, actor Actor, req dto.AssignDeliveryRequest) (*models.Order, error) {
	o, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	ownsRestaurant, err := s.ownsPrimaryRestaurant(ctx, actor.UserID, o.RestaurantID)
	if err != nil {
		return nil, err
	}
	if !actor.IsAdmin && !ownsRestaurant {
		return nil, ErrForbidden
	}
	canAssign := isOrderTransitionAllowed(o.Status, OrderStatusAssigned) ||
		(o.Status == OrderStatusAssigned && o.DeliveryManID == nil)
	if !canAssign || o.DeliveryManID != nil {
		return nil, fmt.Errorf("%w: only an unassigned order can be assigned a delivery man (current status: %s)", ErrConflict, o.Status)
	}
	if o.Delivery == nil {
		return nil, fmt.Errorf("%w: order has no delivery record", ErrInvalidInput)
	}
	if o.Delivery.Status != DeliveryStatusPending {
		return nil, fmt.Errorf("%w: delivery is already %s", ErrConflict, o.Delivery.Status)
	}
	driver, err := s.orders.FindUserWithRole(ctx, req.DeliveryManID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return nil, fmt.Errorf("%w: delivery man does not exist", ErrInvalidInput)
		}
		return nil, mapRepoErr(err)
	}
	if driver.Role.Name != "delivery_man" {
		return nil, fmt.Errorf("%w: user is not a delivery man", ErrInvalidInput)
	}
	now := time.Now()
	delivery := *o.Delivery
	delivery.DeliveryManID = &driver.ID
	delivery.Status = DeliveryStatusAssigned
	delivery.AssignedAt = &now
	o.DeliveryManID = &driver.ID
	o.Status = OrderStatusAssigned
	if err := s.orders.UpdateOrderWithDelivery(ctx, o, &delivery); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

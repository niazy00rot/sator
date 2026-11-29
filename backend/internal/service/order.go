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
	OrderStatusPending   = "pending"
	OrderStatusConfirmed = "confirmed"
	OrderStatusPreparing = "preparing"
	OrderStatusReady     = "ready"
	OrderStatusPickedUp  = "picked_up"
	OrderStatusDelivered = "delivered"
	OrderStatusCancelled = "cancelled"

	PaymentStatusUnpaid   = "unpaid"
	PaymentStatusPaid     = "paid"
	PaymentStatusRefunded = "refunded"
)

// orderTransitions lists the only legal next statuses for each order status.
var orderTransitions = map[string][]string{
	OrderStatusPending:   {OrderStatusConfirmed, OrderStatusCancelled},
	OrderStatusConfirmed: {OrderStatusPreparing, OrderStatusCancelled},
	OrderStatusPreparing: {OrderStatusReady},
	OrderStatusReady:     {OrderStatusPickedUp},
	OrderStatusPickedUp:  {OrderStatusDelivered},
	OrderStatusDelivered: {},
	OrderStatusCancelled: {},
}

// orderStatusTargetsByRole lists which target statuses each caller may set.
// Admin may set any legal transition; owners and drivers are narrower.
var orderStatusTargetsByRole = map[string][]string{
	"admin":      {OrderStatusConfirmed, OrderStatusPreparing, OrderStatusReady, OrderStatusPickedUp, OrderStatusDelivered, OrderStatusCancelled},
	"restaurant": {OrderStatusConfirmed, OrderStatusPreparing, OrderStatusReady, OrderStatusCancelled},
	"delivery":   {OrderStatusPickedUp, OrderStatusDelivered},
}

func isOrderTransitionAllowed(from, to string) bool {
	for _, next := range orderTransitions[from] {
		if next == to {
			return true
		}
	}
	return false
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

// canViewOrder: admin, the customer, the restaurant owner, or the assigned
// delivery man. Anyone else is forbidden.
func canViewOrder(actor *Actor, o *models.Order) bool {
	if actor == nil {
		return false
	}
	if actor.IsAdmin {
		return true
	}
	if o.CustomerID == actor.UserID {
		return true
	}
	if o.Restaurant.OwnerID == actor.UserID {
		return true
	}
	return o.DeliveryManID != nil && *o.DeliveryManID == actor.UserID
}

// CreateOrder places an order directly from the given items, without a cart.
// All items must belong to the same approved, open restaurant.
func (s *OrderService) CreateOrder(ctx context.Context, actor Actor, req dto.CreateOrderRequest) (*models.Order, error) {
	if len(req.Items) == 0 {
		return nil, fmt.Errorf("%w: order must have at least one item", ErrInvalidInput)
	}
	// All items must be from one restaurant.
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
	if !canViewOrder(&actor, o) {
		return nil, ErrForbidden
	}
	return o, nil
}

func (s *OrderService) ListMine(ctx context.Context, actor Actor, q dto.OrderListQuery) ([]models.Order, int64, error) {
	items, total, err := s.orders.ListOrders(ctx, repository.OrderFilter{
		CustomerID: &actor.UserID, Status: q.Status, Offset: q.Offset(), Limit: q.PageSize,
	})
	return items, total, mapRepoErr(err)
}

func (s *OrderService) ListRestaurantOrders(ctx context.Context, actor Actor, q dto.OrderListQuery) ([]models.Order, int64, error) {
	restaurants, _, err := s.restaurants.List(ctx, repository.RestaurantFilter{
		OwnerID: &actor.UserID, Offset: 0, Limit: 100,
	})
	if err != nil {
		return nil, 0, mapRepoErr(err)
	}
	if len(restaurants) == 0 {
		return []models.Order{}, 0, nil
	}
	ids := make([]uuid.UUID, 0, len(restaurants))
	for _, r := range restaurants {
		ids = append(ids, r.ID)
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
	items, total, err := s.orders.ListOrders(ctx, repository.OrderFilter{
		Status: q.Status, Offset: q.Offset(), Limit: q.PageSize,
	})
	return items, total, mapRepoErr(err)
}

// UpdateStatus moves the order along the flow in schema §3. Which target
// statuses a caller may set depends on who they are: the restaurant owner,
// the assigned delivery man, or an admin.
func (s *OrderService) UpdateStatus(ctx context.Context, id uuid.UUID, actor Actor, req dto.UpdateOrderStatusRequest) (*models.Order, error) {
	o, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	role := ""
	switch {
	case actor.IsAdmin:
		role = "admin"
	case o.Restaurant.OwnerID == actor.UserID:
		role = "restaurant"
	case o.DeliveryManID != nil && *o.DeliveryManID == actor.UserID:
		role = "delivery"
	default:
		return nil, ErrForbidden
	}
	allowed := false
	for _, target := range orderStatusTargetsByRole[role] {
		if target == req.Status {
			allowed = true
			break
		}
	}
	if !allowed {
		return nil, fmt.Errorf("%w: %s may not set status to %s", ErrForbidden, role, req.Status)
	}
	if !isOrderTransitionAllowed(o.Status, req.Status) {
		return nil, fmt.Errorf("%w: cannot move order from %s to %s", ErrConflict, o.Status, req.Status)
	}
	o.Status = req.Status
	if req.Status == OrderStatusCancelled {
		now := time.Now()
		o.CancelledAt = &now
		o.CancelReason = req.CancelReason
	}
	if err := s.orders.UpdateOrder(ctx, o); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

// Cancel lets the customer, the restaurant owner, or an admin cancel an
// order that is still pending or confirmed. The delivery row is cancelled
// together with the order, in one transaction.
func (s *OrderService) Cancel(ctx context.Context, id uuid.UUID, actor Actor, req dto.CancelOrderRequest) (*models.Order, error) {
	o, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	isOwner := o.CustomerID == actor.UserID || o.Restaurant.OwnerID == actor.UserID
	if !actor.IsAdmin && !isOwner {
		return nil, ErrForbidden
	}
	if o.Status != OrderStatusPending && o.Status != OrderStatusConfirmed {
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

// AssignDelivery manually assigns a delivery man to a ready order.
// Only an admin or the restaurant owner may assign.
func (s *OrderService) AssignDelivery(ctx context.Context, id uuid.UUID, actor Actor, req dto.AssignDeliveryRequest) (*models.Order, error) {
	o, err := s.get(ctx, id)
	if err != nil {
		return nil, err
	}
	if !actor.IsAdmin && o.Restaurant.OwnerID != actor.UserID {
		return nil, ErrForbidden
	}
	if o.Status != OrderStatusReady {
		return nil, fmt.Errorf("%w: only a ready order can be assigned a delivery man (current status: %s)", ErrConflict, o.Status)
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
	if err := s.orders.UpdateOrderWithDelivery(ctx, o, &delivery); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.get(ctx, id)
}

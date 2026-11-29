package service

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"

	"github.com/google/uuid"
)

// PaymentMethodCash is the only payment method in v1.
const PaymentMethodCash = "cash_on_delivery"

type CartService struct {
	carts       *repository.CartRepository
	menu        *repository.MenuRepository
	restaurants *repository.RestaurantRepository
	orders      *repository.OrderRepository
}

func NewCartService(carts *repository.CartRepository, menu *repository.MenuRepository, restaurants *repository.RestaurantRepository, orders *repository.OrderRepository) *CartService {
	return &CartService{carts: carts, menu: menu, restaurants: restaurants, orders: orders}
}

// orderableRestaurant loads the restaurant and requires it to be approved
// and open: no cart or order may target a closed or unapproved restaurant.
func orderableRestaurant(ctx context.Context, restaurants *repository.RestaurantRepository, id uuid.UUID) (*models.Restaurant, error) {
	r, err := restaurants.FindByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if r.Status != RestaurantStatusApproved {
		return nil, fmt.Errorf("%w: restaurant is not approved", ErrConflict)
	}
	if !r.IsOpen {
		return nil, fmt.Errorf("%w: restaurant is closed", ErrConflict)
	}
	return r, nil
}

func (s *CartService) GetCart(ctx context.Context, actor Actor) (*models.Cart, error) {
	cart, err := s.carts.FindCartByCustomer(ctx, actor.UserID)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	return cart, nil
}

func (s *CartService) AddItem(ctx context.Context, actor Actor, req dto.AddCartItemRequest) (*models.Cart, error) {
	p, err := s.menu.FindProductByID(ctx, req.ProductID)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if !p.IsAvailable {
		return nil, fmt.Errorf("%w: product is not available", ErrConflict)
	}
	if _, err := orderableRestaurant(ctx, s.restaurants, p.RestaurantID); err != nil {
		return nil, err
	}

	cart, err := s.carts.FindCartByCustomer(ctx, actor.UserID)
	if err != nil {
		if !errors.Is(err, repository.ErrNotFound) {
			return nil, mapRepoErr(err)
		}
		cart = &models.Cart{CustomerID: actor.UserID, RestaurantID: p.RestaurantID}
		if err := s.carts.CreateCart(ctx, cart); err != nil {
			return nil, mapRepoErr(err)
		}
	} else if cart.RestaurantID != p.RestaurantID {
		// Single-restaurant cart: never silently drop the other items.
		return nil, fmt.Errorf("%w: cart already has items from another restaurant; clear it first", ErrConflict)
	}

	item := &models.CartItem{
		CartID: cart.ID, ProductID: p.ID,
		Quantity: req.Quantity, UnitPrice: p.Price, Note: req.Note,
	}
	if err := s.carts.UpsertItem(ctx, item); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.GetCart(ctx, actor)
}

func (s *CartService) UpdateItem(ctx context.Context, actor Actor, id uuid.UUID, req dto.UpdateCartItemRequest) (*models.Cart, error) {
	item, err := s.carts.FindItemByID(ctx, id)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if item.Cart.CustomerID != actor.UserID {
		return nil, ErrForbidden
	}
	if req.Quantity != nil {
		item.Quantity = *req.Quantity
	}
	if req.Note != nil {
		item.Note = req.Note
	}
	if err := s.carts.UpdateItem(ctx, item); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.GetCart(ctx, actor)
}

func (s *CartService) RemoveItem(ctx context.Context, actor Actor, id uuid.UUID) error {
	item, err := s.carts.FindItemByID(ctx, id)
	if err != nil {
		return mapRepoErr(err)
	}
	if item.Cart.CustomerID != actor.UserID {
		return ErrForbidden
	}
	return mapRepoErr(s.carts.DeleteItem(ctx, id))
}

func (s *CartService) ClearCart(ctx context.Context, actor Actor) error {
	cart, err := s.carts.FindCartByCustomer(ctx, actor.UserID)
	if err != nil {
		if errors.Is(err, repository.ErrNotFound) {
			return nil // clearing an empty cart is a no-op
		}
		return mapRepoErr(err)
	}
	return mapRepoErr(s.carts.DeleteCart(ctx, cart.ID))
}

// ---------- checkout ----------

// orderLine is one validated line before it becomes an OrderItem.
type orderLine struct {
	ProductID   uuid.UUID
	ProductName string
	UnitPrice   float64
	Quantity    int
	Note        *string
}

// buildOrderFromLines re-reads every product, requires it to be available,
// and computes all money server-side. Client-supplied totals are never used.
func buildOrderFromLines(ctx context.Context, menu *repository.MenuRepository, lines []orderLine) ([]models.OrderItem, float64, error) {
	items := make([]models.OrderItem, 0, len(lines))
	var subtotal float64
	for _, line := range lines {
		p, err := menu.FindProductByID(ctx, line.ProductID)
		if err != nil {
			return nil, 0, mapRepoErr(err)
		}
		if !p.IsAvailable {
			return nil, 0, fmt.Errorf("%w: product %s is not available", ErrConflict, p.Name)
		}
		lineTotal := p.Price * float64(line.Quantity)
		subtotal += lineTotal
		items = append(items, models.OrderItem{
			ProductID: p.ID, ProductName: p.Name, UnitPrice: p.Price,
			Quantity: line.Quantity, LineTotal: lineTotal, Note: line.Note,
		})
	}
	return items, subtotal, nil
}

func newOrder(actor Actor, restaurantID uuid.UUID, subtotal float64, city, area, street string, buildingNumber *string, latitude, longitude *float64, phone string, note *string) *models.Order {
	method := PaymentMethodCash
	return &models.Order{
		CustomerID: actor.UserID, RestaurantID: restaurantID,
		Status: OrderStatusPending, PaymentMethod: &method, PaymentStatus: PaymentStatusUnpaid,
		Subtotal: subtotal, DeliveryFee: 0, Total: subtotal,
		DeliveryCity:           strings.TrimSpace(city),
		DeliveryArea:           strings.TrimSpace(area),
		DeliveryStreet:         strings.TrimSpace(street),
		DeliveryBuildingNumber: buildingNumber,
		DeliveryLatitude:       latitude,
		DeliveryLongitude:      longitude,
		DeliveryPhone:          strings.TrimSpace(phone),
		Note:                   note,
	}
}

// Checkout turns the actor's cart into an order and clears the cart, in one
// transaction. The restaurant must be approved and open, the cart non-empty,
// and every product available at live prices.
func (s *CartService) Checkout(ctx context.Context, actor Actor, req dto.CheckoutRequest) (*models.Order, error) {
	cart, err := s.carts.FindCartByCustomer(ctx, actor.UserID)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	if len(cart.Items) == 0 {
		return nil, fmt.Errorf("%w: cart is empty", ErrConflict)
	}
	if _, err := orderableRestaurant(ctx, s.restaurants, cart.RestaurantID); err != nil {
		return nil, err
	}
	lines := make([]orderLine, 0, len(cart.Items))
	for _, item := range cart.Items {
		lines = append(lines, orderLine{
			ProductID: item.ProductID, Quantity: item.Quantity, Note: item.Note,
		})
	}
	items, subtotal, err := buildOrderFromLines(ctx, s.menu, lines)
	if err != nil {
		return nil, err
	}
	order := newOrder(actor, cart.RestaurantID, subtotal,
		req.DeliveryCity, req.DeliveryArea, req.DeliveryStreet,
		req.DeliveryBuildingNumber, req.DeliveryLatitude, req.DeliveryLongitude,
		req.DeliveryPhone, req.Note)
	if err := s.orders.Checkout(ctx, cart.ID, order, items); err != nil {
		return nil, mapRepoErr(err)
	}
	return s.orders.FindOrderByID(ctx, order.ID)
}

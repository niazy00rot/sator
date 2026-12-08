package dto

import (
	"time"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
)


type AddCartItemRequest struct {
	ProductID uuid.UUID `json:"product_id" binding:"required"`
	Quantity  int       `json:"quantity" binding:"required,gt=0"`
	Note      *string   `json:"note"`
}

type UpdateCartItemRequest struct {
	Quantity *int    `json:"quantity" binding:"omitempty,gt=0"`
	Note     *string `json:"note"`
}


type deliveryAddress struct {
	DeliveryCity           string   `json:"delivery_city" binding:"required,max=100"`
	DeliveryArea           string   `json:"delivery_area" binding:"required,max=100"`
	DeliveryStreet         string   `json:"delivery_street" binding:"required,max=255"`
	DeliveryBuildingNumber *string  `json:"delivery_building_number" binding:"omitempty,max=30"`
	DeliveryLatitude       *float64 `json:"delivery_latitude" binding:"omitempty,min=-90,max=90"`
	DeliveryLongitude      *float64 `json:"delivery_longitude" binding:"omitempty,min=-180,max=180"`
	DeliveryPhone          string   `json:"delivery_phone" binding:"required,max=20"`
}

type CheckoutRequest struct {
	DeliveryCity           string   `json:"delivery_city" binding:"required,max=100"`
	DeliveryAddress        string   `json:"delivery_address" binding:"omitempty,max=255"`
	DeliveryArea           string   `json:"delivery_area" binding:"omitempty,max=100"`
	DeliveryStreet         string   `json:"delivery_street" binding:"omitempty,max=255"`
	DeliveryBuildingNumber *string  `json:"delivery_building_number" binding:"omitempty,max=30"`
	DeliveryPhone          string   `json:"delivery_phone" binding:"required,max=20"`
	Note                   *string  `json:"note"`
}

type CreateOrderItemRequest struct {
	ProductID uuid.UUID `json:"product_id" binding:"required"`
	Quantity  int       `json:"quantity" binding:"required,gt=0"`
	Note      *string   `json:"note"`
}

type CreateOrderRequest struct {
	deliveryAddress
	Items []CreateOrderItemRequest `json:"items" binding:"required,min=1"`
	Note  *string                  `json:"note"`
}

type UpdateOrderStatusRequest struct {
	Status       string  `json:"status" binding:"required,oneof=pending confirmed preparing ready picked_up delivered cancelled"`
	CancelReason *string `json:"cancel_reason"`
}

type CancelOrderRequest struct {
	Reason *string `json:"reason"`
}

type AssignDeliveryRequest struct {
	DeliveryManID uuid.UUID `json:"delivery_man_id" binding:"required"`
}


type UpdateDeliveryStatusRequest struct {
	Status string `json:"status" binding:"required,oneof=assigned picked_up on_the_way delivered cancelled"`
}

type UpdateDeliveryLocationRequest struct {
	Latitude  *float64 `json:"latitude" binding:"required,min=-90,max=90"`
	Longitude *float64 `json:"longitude" binding:"required,min=-180,max=180"`
}

type OrderListQuery struct {
	Pagination
	Status       string `form:"status"`
	RestaurantID string `form:"restaurant_id"`
}


type CartItemResponse struct {
	ID          uuid.UUID `json:"id"`
	CartID      uuid.UUID `json:"cart_id"`
	ProductID   uuid.UUID `json:"product_id"`
	ProductName string    `json:"product_name"`
	UnitPrice   float64   `json:"unit_price"`
	Quantity    int       `json:"quantity"`
	LineTotal   float64   `json:"line_total"`
	Note        *string   `json:"note"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type CartResponse struct {
	ID             uuid.UUID          `json:"id"`
	CustomerID     uuid.UUID          `json:"customer_id"`
	RestaurantID   uuid.UUID          `json:"restaurant_id"`
	RestaurantName string             `json:"restaurant_name"`
	Items          []CartItemResponse `json:"items"`
	Subtotal       float64            `json:"subtotal"`
	CreatedAt      time.Time          `json:"created_at"`
	UpdatedAt      time.Time          `json:"updated_at"`
}

func NewCartItemResponse(item *models.CartItem) CartItemResponse {
	name := ""
	if item.Product.ID != uuid.Nil {
		name = item.Product.Name
	}
	return CartItemResponse{
		ID: item.ID, CartID: item.CartID, ProductID: item.ProductID, ProductName: name,
		UnitPrice: item.UnitPrice, Quantity: item.Quantity,
		LineTotal: item.UnitPrice * float64(item.Quantity), Note: item.Note,
		CreatedAt: item.CreatedAt, UpdatedAt: item.UpdatedAt,
	}
}

func NewCartResponse(cart *models.Cart) CartResponse {
	res := CartResponse{
		ID: cart.ID, CustomerID: cart.CustomerID, RestaurantID: cart.RestaurantID,
		RestaurantName: cart.Restaurant.Name, Items: make([]CartItemResponse, 0, len(cart.Items)),
		CreatedAt: cart.CreatedAt, UpdatedAt: cart.UpdatedAt,
	}
	for i := range cart.Items {
		item := NewCartItemResponse(&cart.Items[i])
		res.Items = append(res.Items, item)
		res.Subtotal += item.LineTotal
	}
	return res
}


type OrderItemResponse struct {
	ID          uuid.UUID `json:"id"`
	OrderID     uuid.UUID `json:"order_id"`
	ProductID   uuid.UUID `json:"product_id"`
	ProductName string    `json:"product_name"`
	UnitPrice   float64   `json:"unit_price"`
	Quantity    int       `json:"quantity"`
	LineTotal   float64   `json:"line_total"`
	Note        *string   `json:"note"`
}

type OrderResponse struct {
	ID                     uuid.UUID           `json:"id"`
	CustomerID             uuid.UUID           `json:"customer_id"`
	RestaurantID           uuid.UUID           `json:"restaurant_id"`
	DeliveryManID          *uuid.UUID          `json:"delivery_man_id"`
	Status                 string              `json:"status"`
	DeliveryStatus         string              `json:"delivery_status"`
	PaymentMethod          *string             `json:"payment_method"`
	PaymentStatus          string              `json:"payment_status"`
	Subtotal               float64             `json:"subtotal"`
	DeliveryFee            float64             `json:"delivery_fee"`
	Total                  float64             `json:"total"`
	DeliveryCity           string              `json:"delivery_city"`
	DeliveryArea           string              `json:"delivery_area"`
	DeliveryStreet         string              `json:"delivery_street"`
	DeliveryBuildingNumber *string             `json:"delivery_building_number"`
	DeliveryLatitude       *float64            `json:"delivery_latitude"`
	DeliveryLongitude      *float64            `json:"delivery_longitude"`
	DeliveryPhone          string              `json:"delivery_phone"`
	Note                   *string             `json:"note"`
	CancelReason           *string             `json:"cancel_reason"`
	CancelledAt            *time.Time          `json:"cancelled_at"`
	Items                  []OrderItemResponse `json:"items"`
	CreatedAt              time.Time           `json:"created_at"`
	UpdatedAt              time.Time           `json:"updated_at"`
}

func NewOrderItemResponse(item *models.OrderItem) OrderItemResponse {
	return OrderItemResponse{
		ID: item.ID, OrderID: item.OrderID, ProductID: item.ProductID,
		ProductName: item.ProductName, UnitPrice: item.UnitPrice, Quantity: item.Quantity,
		LineTotal: item.LineTotal, Note: item.Note,
	}
}

func NewOrderResponse(o *models.Order) OrderResponse {
	deliveryStatus := ""
	if o.Delivery != nil {
		deliveryStatus = o.Delivery.Status
	}
	res := OrderResponse{
		ID: o.ID, CustomerID: o.CustomerID, RestaurantID: o.RestaurantID,
		DeliveryManID: o.DeliveryManID, Status: o.Status, DeliveryStatus: deliveryStatus,
		PaymentMethod: o.PaymentMethod, PaymentStatus: o.PaymentStatus,
		Subtotal: o.Subtotal, DeliveryFee: o.DeliveryFee, Total: o.Total,
		DeliveryCity: o.DeliveryCity, DeliveryArea: o.DeliveryArea,
		DeliveryStreet: o.DeliveryStreet, DeliveryBuildingNumber: o.DeliveryBuildingNumber,
		DeliveryLatitude: o.DeliveryLatitude, DeliveryLongitude: o.DeliveryLongitude,
		DeliveryPhone: o.DeliveryPhone, Note: o.Note, CancelReason: o.CancelReason,
		CancelledAt: o.CancelledAt, Items: make([]OrderItemResponse, 0, len(o.Items)),
		CreatedAt: o.CreatedAt, UpdatedAt: o.UpdatedAt,
	}
	for i := range o.Items {
		res.Items = append(res.Items, NewOrderItemResponse(&o.Items[i]))
	}
	return res
}

func NewOrderResponses(list []models.Order) []OrderResponse {
	out := make([]OrderResponse, 0, len(list))
	for i := range list {
		out = append(out, NewOrderResponse(&list[i]))
	}
	return out
}


type DeliveryResponse struct {
	ID               uuid.UUID  `json:"id"`
	OrderID          uuid.UUID  `json:"order_id"`
	DeliveryManID    *uuid.UUID `json:"delivery_man_id"`
	Status           string     `json:"status"`
	AssignedAt       *time.Time `json:"assigned_at"`
	PickedUpAt       *time.Time `json:"picked_up_at"`
	DeliveredAt      *time.Time `json:"delivered_at"`
	CurrentLatitude  *float64   `json:"current_latitude"`
	CurrentLongitude *float64   `json:"current_longitude"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
}

func NewDeliveryResponse(d *models.Delivery) DeliveryResponse {
	return DeliveryResponse{
		ID: d.ID, OrderID: d.OrderID, DeliveryManID: d.DeliveryManID, Status: d.Status,
		AssignedAt: d.AssignedAt, PickedUpAt: d.PickedUpAt, DeliveredAt: d.DeliveredAt,
		CurrentLatitude: d.CurrentLatitude, CurrentLongitude: d.CurrentLongitude,
		CreatedAt: d.CreatedAt, UpdatedAt: d.UpdatedAt,
	}
}

func NewDeliveryResponses(list []models.Delivery) []DeliveryResponse {
	out := make([]DeliveryResponse, 0, len(list))
	for i := range list {
		out = append(out, NewDeliveryResponse(&list[i]))
	}
	return out
}

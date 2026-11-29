package models

import (
	"time"

	"github.com/google/uuid"
)

// Order is the immutable record of a placed order. It is never soft-deleted:
// cancellation is a status change only (see schema §2.3).
type Order struct {
	ID           uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	CustomerID   uuid.UUID  `gorm:"type:uuid;not null;index" json:"customer_id"`
	Customer     User       `gorm:"foreignKey:CustomerID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT" json:"-"`
	RestaurantID uuid.UUID  `gorm:"type:uuid;not null;index" json:"restaurant_id"`
	Restaurant   Restaurant `gorm:"foreignKey:RestaurantID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT" json:"-"`
	// DeliveryManID mirrors the assigned delivery (see Delivery). It is set
	// when a delivery man is assigned and kept in sync with the Delivery row.
	DeliveryManID *uuid.UUID `gorm:"type:uuid;index" json:"delivery_man_id"`
	DeliveryMan   *User      `gorm:"foreignKey:DeliveryManID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL" json:"-"`

	Status        string  `gorm:"type:varchar(30);not null;default:pending" json:"status"`
	PaymentMethod *string `gorm:"type:varchar(30)" json:"payment_method"`
	PaymentStatus string  `gorm:"type:varchar(30);not null;default:unpaid" json:"payment_status"`

	Subtotal    float64 `gorm:"type:numeric(12,2);not null" json:"subtotal"`
	DeliveryFee float64 `gorm:"type:numeric(12,2);not null;default:0" json:"delivery_fee"`
	Total       float64 `gorm:"type:numeric(12,2);not null" json:"total"`

	// Delivery address/phone are snapshots taken at checkout: the user's
	// address may change later, the order must not.
	DeliveryCity           string   `gorm:"type:varchar(100);not null" json:"delivery_city"`
	DeliveryArea           string   `gorm:"type:varchar(100);not null" json:"delivery_area"`
	DeliveryStreet         string   `gorm:"type:varchar(255);not null" json:"delivery_street"`
	DeliveryBuildingNumber *string  `gorm:"type:varchar(30)" json:"delivery_building_number"`
	DeliveryLatitude       *float64 `gorm:"type:numeric(10,7)" json:"delivery_latitude"`
	DeliveryLongitude      *float64 `gorm:"type:numeric(10,7)" json:"delivery_longitude"`
	DeliveryPhone          string   `gorm:"type:varchar(20);not null" json:"delivery_phone"`

	Note         *string    `gorm:"type:text" json:"note"`
	CancelReason *string    `gorm:"type:text" json:"cancel_reason"`
	CancelledAt  *time.Time `json:"cancelled_at"`

	Items    []OrderItem `gorm:"foreignKey:OrderID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"items,omitempty"`
	Delivery *Delivery   `gorm:"foreignKey:OrderID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"delivery,omitempty"`

	CreatedAt time.Time `gorm:"not null" json:"created_at"`
	UpdatedAt time.Time `gorm:"not null" json:"updated_at"`
}

// OrderItem is a snapshot of one product at order time. Immutable after creation.
type OrderItem struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OrderID     uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_order_items_order_product" json:"order_id"`
	Order       Order     `gorm:"foreignKey:OrderID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"-"`
	ProductID   uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_order_items_order_product" json:"product_id"`
	Product     Product   `gorm:"foreignKey:ProductID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT" json:"-"`
	ProductName string    `gorm:"type:varchar(150);not null" json:"product_name"`
	UnitPrice   float64   `gorm:"type:numeric(12,2);not null" json:"unit_price"`
	Quantity    int       `gorm:"not null" json:"quantity"`
	LineTotal   float64   `gorm:"type:numeric(12,2);not null" json:"line_total"`
	Note        *string   `gorm:"type:text" json:"note"`

	CreatedAt time.Time `gorm:"not null" json:"created_at"`
	UpdatedAt time.Time `gorm:"not null" json:"updated_at"`
}

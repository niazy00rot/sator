package models

import (
	"time"

	"github.com/google/uuid"
)

// Delivery is the courier leg of one order. One delivery per order in v1.
// It is created (status "pending") together with the order and tracks the
// assignment and the driver's progress separately from the order status.
type Delivery struct {
	ID            uuid.UUID  `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OrderID       uuid.UUID  `gorm:"type:uuid;not null;uniqueIndex" json:"order_id"`
	Order         Order      `gorm:"foreignKey:OrderID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"-"`
	DeliveryManID *uuid.UUID `gorm:"type:uuid;index" json:"delivery_man_id"`
	DeliveryMan   *User      `gorm:"foreignKey:DeliveryManID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:SET NULL" json:"-"`

	Status string `gorm:"type:varchar(30);not null;default:pending" json:"status"`

	AssignedAt  *time.Time `json:"assigned_at"`
	PickedUpAt  *time.Time `json:"picked_up_at"`
	DeliveredAt *time.Time `json:"delivered_at"`

	// Current driver location, updated by the delivery man.
	CurrentLatitude  *float64 `gorm:"type:numeric(10,7)" json:"current_latitude"`
	CurrentLongitude *float64 `gorm:"type:numeric(10,7)" json:"current_longitude"`

	CreatedAt time.Time `gorm:"not null" json:"created_at"`
	UpdatedAt time.Time `gorm:"not null" json:"updated_at"`
}

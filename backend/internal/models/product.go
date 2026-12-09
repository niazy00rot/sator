package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Product struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	RestaurantID uuid.UUID `gorm:"type:uuid;not null;index" json:"restaurant_id"`
	CategoryID   uuid.UUID `gorm:"type:uuid;not null;index" json:"category_id"`

	Restaurant Restaurant         `gorm:"foreignKey:RestaurantID;references:ID;constraint:OnDelete:CASCADE" json:"-"`
	Category   RestaurantCategory `gorm:"foreignKey:CategoryID;references:ID;constraint:OnDelete:RESTRICT" json:"category"`

	Name                   string  `gorm:"type:varchar(150);not null" json:"name"`
	Description            *string `gorm:"type:text" json:"description"`
	Price                  float64 `gorm:"type:numeric(12,2);not null" json:"price"`
	ImageURL               *string `gorm:"type:text" json:"image_url"`
	ImagePublicID          *string `gorm:"type:varchar(255)" json:"-"`
	PreparationTimeMinutes int     `gorm:"not null;default:0" json:"preparation_time_minutes"`
	IsAvailable            bool    `gorm:"not null;default:true" json:"is_available"`

	CreatedAt time.Time      `gorm:"not null" json:"created_at"`
	UpdatedAt time.Time      `gorm:"not null" json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

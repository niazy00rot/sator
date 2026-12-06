package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Restaurant struct {
	ID      uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	OwnerID uuid.UUID `gorm:"type:uuid;not null;index" json:"owner_id"`
	Owner   User      `gorm:"foreignKey:OwnerID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT" json:"owner"`

	Name           string  `gorm:"type:varchar(150);not null" json:"name"`
	Description    *string `gorm:"type:text" json:"description"`
	LogoURL        *string `gorm:"type:text" json:"logo_url"`
	LogoPublicID   *string `gorm:"type:varchar(255)" json:"-"`
	CoverImageURL  *string `gorm:"type:text" json:"cover_image_url"`
	CoverPublicID  *string `gorm:"type:varchar(255)" json:"-"`
	Phone          string  `gorm:"type:varchar(20);not null" json:"phone"`
	Email          *string `gorm:"type:varchar(255)" json:"email"`
	Status         string  `gorm:"type:varchar(30);not null;default:pending" json:"status"`
	IsOpen         bool    `gorm:"not null;default:false" json:"is_open"`
	CommissionRate float64 `gorm:"type:numeric(5,2);not null;default:0" json:"commission_rate"`

	City           string   `gorm:"type:varchar(100);not null" json:"city"`
	Area           string   `gorm:"type:varchar(100);not null" json:"area"`
	Street         string   `gorm:"type:varchar(255);not null" json:"street"`
	BuildingNumber *string  `gorm:"type:varchar(30)" json:"building_number"`
	Latitude       *float64 `gorm:"type:numeric(10,7)" json:"latitude"`
	Longitude      *float64 `gorm:"type:numeric(10,7)" json:"longitude"`

	RestaurantCategories []RestaurantCategory `gorm:"many2many:restaurant_category_links;" json:"restaurant_categories,omitempty"`

	Products []Product `gorm:"foreignKey:RestaurantID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE" json:"products,omitempty"`

	CreatedAt time.Time      `gorm:"not null" json:"created_at"`
	UpdatedAt time.Time      `gorm:"not null" json:"updated_at"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

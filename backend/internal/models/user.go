package models

import (
	"time"

	"github.com/google/uuid"
)

type User struct {
	ID           uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name         string    `gorm:"type:varchar(150);not null" json:"name"`
	Email        string    `gorm:"type:varchar(255);uniqueIndex" json:"email"`
	PasswordHash string    `gorm:"type:text" json:"-"`
	Phone        string    `gorm:"type:varchar(20);uniqueIndex" json:"phone"`
	Address      string    `gorm:"type:text" json:"address"`
	DateOfBirth  time.Time `gorm:"type:date" json:"date_of_birth"`

	IsVerified bool `gorm:"not null;default:false" json:"is_verified"`
	IsActive   bool `gorm:"not null;default:true" json:"is_active"`

	RoleID uuid.UUID `gorm:"type:uuid;not null;index" json:"role_id"`
	Role   Role      `gorm:"foreignKey:RoleID;references:ID;constraint:OnUpdate:CASCADE,OnDelete:RESTRICT" json:"role"`

	RefreshTokens []RefreshToken    `gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE" json:"-"`
	AuthProviders []UserAuthProvider `gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE" json:"-"`

	Restaurants []Restaurant `gorm:"foreignKey:OwnerID" json:"restaurants,omitempty"`

	CreatedAt time.Time `gorm:"not null" json:"created_at"`
	UpdatedAt time.Time `gorm:"not null" json:"updated_at"`
}

// ======================================================
// ROLE
// ======================================================

type Role struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name        string    `gorm:"type:varchar(50);uniqueIndex;not null" json:"name"`
	Description string    `gorm:"type:text" json:"description"`

	RolesPermissions []RolePermission `gorm:"foreignKey:RoleID;constraint:OnDelete:CASCADE" json:"roles_permissions,omitempty"`

	CreatedAt time.Time `gorm:"not null" json:"created_at"`
}

// ======================================================
// PERMISSION
// ======================================================

type Permission struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	Name        string    `gorm:"type:varchar(100);uniqueIndex;not null" json:"name"`
	Description string    `gorm:"type:text" json:"description"`

	RolesPermissions []RolePermission `gorm:"foreignKey:PermissionID;constraint:OnDelete:CASCADE" json:"roles_permissions,omitempty"`
}

// ======================================================
// ROLE PERMISSION
// ======================================================

type RolePermission struct {
	RoleID uuid.UUID `gorm:"type:uuid;primaryKey" json:"role_id"`
	Role   Role      `gorm:"foreignKey:RoleID;references:ID;constraint:OnDelete:CASCADE" json:"-"`

	PermissionID uuid.UUID  `gorm:"type:uuid;primaryKey" json:"permission_id"`
	Permission   Permission `gorm:"foreignKey:PermissionID;references:ID;constraint:OnDelete:CASCADE" json:"-"`
}

// ======================================================
// REFRESH TOKEN
// ======================================================

type RefreshToken struct {
	ID        uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID    uuid.UUID `gorm:"type:uuid;not null;index" json:"user_id"`
	User      User      `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE" json:"-"`

	TokenHash string     `gorm:"type:text;not null" json:"-"`
	ExpiresAt time.Time  `gorm:"not null" json:"expires_at"`
	RevokedAt *time.Time `json:"revoked_at"`

	CreatedAt time.Time `gorm:"not null" json:"created_at"`
}

// ======================================================
// USER AUTH PROVIDER
// ======================================================

type UserAuthProvider struct {
	ID     uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID uuid.UUID `gorm:"type:uuid;not null;index" json:"user_id"`
	User   User      `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE" json:"-"`

	Provider       string `gorm:"type:varchar(30);not null" json:"provider"`
	ProviderUserID string `gorm:"type:varchar(255);not null" json:"provider_user_id"`
	Email          string `gorm:"type:varchar(255)" json:"email"`

	CreatedAt time.Time `gorm:"not null" json:"created_at"`
	UpdatedAt time.Time `gorm:"not null" json:"updated_at"`
}

package models

import (
	"time"

	"github.com/google/uuid"
)

// PasswordReset is a single-use token for the forgot-password flow. Only the
// SHA-256 hash is stored; the raw token is shown to the user once (in dev,
// via a server log) and never persisted. There is no email service in this
// stack, so the token is not delivered by email.
type PasswordReset struct {
	ID     uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	UserID uuid.UUID `gorm:"type:uuid;not null;index" json:"user_id"`
	User   User      `gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE" json:"-"`

	TokenHash string `gorm:"type:text;not null;uniqueIndex" json:"-"`

	ExpiresAt time.Time  `gorm:"not null" json:"expires_at"`
	UsedAt    *time.Time `json:"used_at"`

	CreatedAt time.Time `gorm:"not null" json:"created_at"`
}

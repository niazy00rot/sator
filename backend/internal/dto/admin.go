package dto

import (
	"time"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
)

// AdminUserResponse is the admin's view of one account. It never carries a
// password hash.
type AdminUserResponse struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	Phone     string    `json:"phone"`
	Role      string    `json:"role"`
	IsActive  bool      `json:"is_active"`
	CreatedAt time.Time `json:"created_at"`
}

func NewAdminUserResponse(u models.User, roleName string) AdminUserResponse {
	return AdminUserResponse{
		ID:        u.ID,
		Name:      u.Name,
		Email:     u.Email,
		Phone:     u.Phone,
		Role:      roleName,
		IsActive:  u.IsActive,
		CreatedAt: u.CreatedAt,
	}
}

func NewAdminUserResponses(list []models.User) []AdminUserResponse {
	out := make([]AdminUserResponse, 0, len(list))
	for i := range list {
		out = append(out, NewAdminUserResponse(list[i], list[i].Role.Name))
	}
	return out
}

// AdminUserListQuery filters the admin user list. Role uses the DB role
// names (customer, restaurant_owner, admin, delivery_man); search matches
// name or email.
type AdminUserListQuery struct {
	Role   string `form:"role"`
	Search string `form:"search"`
	Page   int    `form:"page"`
	Limit  int    `form:"limit"`
}

func (q *AdminUserListQuery) Normalize() {
	if q.Page < 1 {
		q.Page = 1
	}
	if q.Limit < 1 {
		q.Limit = 20
	}
	if q.Limit > 100 {
		q.Limit = 100
	}
}

func (q AdminUserListQuery) Offset() int { return (q.Page - 1) * q.Limit }

type CreateAdminUserRequest struct {
	Name     string `json:"name" binding:"required,min=1,max=150"`
	Email    string `json:"email" binding:"required,email,max=255"`
	Password string `json:"password" binding:"required,min=8,max=72"`
	Phone    string `json:"phone" binding:"omitempty,max=20"`
	Role     string `json:"role" binding:"required,oneof=customer restaurant_owner admin delivery_man"`
}

type UpdateAdminUserRequest struct {
	Name     *string `json:"name" binding:"omitempty,min=1,max=150"`
	Email    *string `json:"email" binding:"omitempty,email,max=255"`
	Phone    *string `json:"phone" binding:"omitempty,max=20"`
	Role     *string `json:"role" binding:"omitempty,oneof=customer restaurant_owner admin delivery_man"`
	IsActive *bool   `json:"is_active"`
}

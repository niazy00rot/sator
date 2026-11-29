package dto

import (
	"time"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
)

// ---------- menu category requests ----------

type CreateMenuCategoryRequest struct {
	Name        string  `json:"name" binding:"required,max=100"`
	Description *string `json:"description"`
	ImageURL    *string `json:"image_url"`
	SortOrder   *int    `json:"sort_order" binding:"omitempty,min=0"`
	IsActive    *bool   `json:"is_active"`
}

type UpdateMenuCategoryRequest struct {
	Name        *string `json:"name" binding:"omitempty,min=1,max=100"`
	Description *string `json:"description"`
	ImageURL    *string `json:"image_url"`
	SortOrder   *int    `json:"sort_order" binding:"omitempty,min=0"`
	IsActive    *bool   `json:"is_active"`
}

// ---------- product requests ----------

type CreateProductRequest struct {
	CategoryID             uuid.UUID `json:"category_id" binding:"required"`
	Name                   string    `json:"name" binding:"required,max=150"`
	Description            *string   `json:"description"`
	Price                  float64   `json:"price" binding:"required,gt=0"`
	ImageURL               *string   `json:"image_url"`
	PreparationTimeMinutes *int      `json:"preparation_time_minutes" binding:"omitempty,min=0,max=1440"`
	IsAvailable            *bool     `json:"is_available"`
}

type UpdateProductRequest struct {
	CategoryID             *uuid.UUID `json:"category_id"`
	Name                   *string    `json:"name" binding:"omitempty,min=1,max=150"`
	Description            *string    `json:"description"`
	Price                  *float64   `json:"price" binding:"omitempty,gt=0"`
	ImageURL               *string    `json:"image_url"`
	PreparationTimeMinutes *int       `json:"preparation_time_minutes" binding:"omitempty,min=0,max=1440"`
	IsAvailable            *bool      `json:"is_available"`
}

type SetAvailabilityRequest struct {
	IsAvailable *bool `json:"is_available" binding:"required"`
}

type ProductListQuery struct {
	Pagination
	CategoryID string `form:"category_id"`
	Available  *bool  `form:"available"`
	Q          string `form:"q"`
}

// ---------- responses ----------

type ProductResponse struct {
	ID                     uuid.UUID `json:"id"`
	RestaurantID           uuid.UUID `json:"restaurant_id"`
	CategoryID             uuid.UUID `json:"category_id"`
	Name                   string    `json:"name"`
	Description            *string   `json:"description"`
	Price                  float64   `json:"price"`
	ImageURL               *string   `json:"image_url"`
	PreparationTimeMinutes int       `json:"preparation_time_minutes"`
	IsAvailable            bool      `json:"is_available"`
	CreatedAt              time.Time `json:"created_at"`
	UpdatedAt              time.Time `json:"updated_at"`
}

type MenuCategoryResponse struct {
	ID           uuid.UUID         `json:"id"`
	RestaurantID uuid.UUID         `json:"restaurant_id"`
	Name         string            `json:"name"`
	Description  *string           `json:"description"`
	ImageURL     *string           `json:"image_url"`
	SortOrder    int               `json:"sort_order"`
	IsActive     bool              `json:"is_active"`
	Products     []ProductResponse `json:"products,omitempty"`
	CreatedAt    time.Time         `json:"created_at"`
	UpdatedAt    time.Time         `json:"updated_at"`
}

func NewProductResponse(p *models.Product) ProductResponse {
	return ProductResponse{
		ID: p.ID, RestaurantID: p.RestaurantID, CategoryID: p.CategoryID, Name: p.Name,
		Description: p.Description, Price: p.Price, ImageURL: p.ImageURL,
		PreparationTimeMinutes: p.PreparationTimeMinutes, IsAvailable: p.IsAvailable,
		CreatedAt: p.CreatedAt, UpdatedAt: p.UpdatedAt,
	}
}

func NewProductResponses(list []models.Product) []ProductResponse {
	out := make([]ProductResponse, 0, len(list))
	for i := range list {
		out = append(out, NewProductResponse(&list[i]))
	}
	return out
}

func NewMenuCategoryResponse(c *models.Category) MenuCategoryResponse {
	res := MenuCategoryResponse{
		ID: c.ID, RestaurantID: c.RestaurantID, Name: c.Name, Description: c.Description,
		ImageURL: c.ImageURL, SortOrder: c.SortOrder, IsActive: c.IsActive,
		CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt,
	}
	if len(c.Products) > 0 {
		res.Products = NewProductResponses(c.Products)
	}
	return res
}

func NewMenuCategoryResponses(list []models.Category) []MenuCategoryResponse {
	out := make([]MenuCategoryResponse, 0, len(list))
	for i := range list {
		out = append(out, NewMenuCategoryResponse(&list[i]))
	}
	return out
}

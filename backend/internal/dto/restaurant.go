package dto

import (
	"strings"
	"time"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
)

type CreateRestaurantRequest struct {
	Name           string      `json:"name" binding:"required,max=150"`
	Description    *string     `json:"description"`
	LogoURL        *string     `json:"logo_url"`
	CoverImageURL  *string     `json:"cover_image_url"`
	Phone          string      `json:"phone" binding:"required,max=20"`
	Email          *string     `json:"email" binding:"omitempty,email,max=255"`
	City           string      `json:"city" binding:"required,max=100"`
	Location       string      `json:"location" binding:"omitempty,max=1000"`
	Area           string      `json:"area" binding:"omitempty,max=100"`
	Street         string      `json:"street" binding:"omitempty,max=255"`
	BuildingNumber *string     `json:"building_number" binding:"omitempty,max=30"`
	Latitude       *float64    `json:"latitude" binding:"omitempty,min=-90,max=90"`
	Longitude      *float64    `json:"longitude" binding:"omitempty,min=-180,max=180"`
	CategoryIDs    []uuid.UUID `json:"category_ids"`
	Password       string      `json:"password"`
}

type UpdateRestaurantRequest struct {
	Name           *string     `json:"name" binding:"omitempty,min=1,max=150"`
	Description    *string     `json:"description"`
	LogoURL        *string     `json:"logo_url"`
	CoverImageURL  *string     `json:"cover_image_url"`
	Phone          *string     `json:"phone" binding:"omitempty,min=1,max=20"`
	Email          *string     `json:"email" binding:"omitempty,email,max=255"`
	City           *string     `json:"city" binding:"omitempty,min=1,max=100"`
	Location       *string     `json:"location" binding:"omitempty,min=1,max=1000"`
	Area           *string     `json:"area" binding:"omitempty,min=1,max=100"`
	Street         *string     `json:"street" binding:"omitempty,min=1,max=255"`
	BuildingNumber *string     `json:"building_number" binding:"omitempty,max=30"`
	Latitude       *float64    `json:"latitude" binding:"omitempty,min=-90,max=90"`
	Longitude      *float64    `json:"longitude" binding:"omitempty,min=-180,max=180"`
	CategoryIDs    []uuid.UUID `json:"category_ids"`
}

type RestaurantListQuery struct {
	Pagination
	All        bool   `form:"all"`
	City       string `form:"city"`
	Area       string `form:"area"`
	Q          string `form:"q"`
	CategoryID string `form:"category_id"`
}

type RestaurantCategoryResponse struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

type RestaurantResponse struct {
	ID             uuid.UUID                    `json:"id"`
	OwnerID        uuid.UUID                    `json:"owner_id"`
	Name           string                       `json:"name"`
	Description    *string                      `json:"description"`
	LogoURL        *string                      `json:"logo_url"`
	CoverImageURL  *string                      `json:"cover_image_url"`
	Phone          string                       `json:"phone"`
	Email          *string                      `json:"email"`
	City           string                       `json:"city"`
	Location       string                       `json:"location"`
	Area           string                       `json:"area"`
	Street         string                       `json:"street"`
	BuildingNumber *string                      `json:"building_number"`
	Latitude       *float64                     `json:"latitude"`
	Longitude      *float64                     `json:"longitude"`
	Categories     []RestaurantCategoryResponse `json:"categories"`
	CreatedAt      time.Time                    `json:"created_at"`
	UpdatedAt      time.Time                    `json:"updated_at"`
}

func NewRestaurantResponse(r *models.Restaurant) RestaurantResponse {
	location := r.Location
	if location == "" {
		location = strings.Trim(strings.Join([]string{r.Area, r.Street}, ", "), ", ")
	}
	res := RestaurantResponse{
		ID: r.ID, OwnerID: r.OwnerID, Name: r.Name, Description: r.Description,
		LogoURL: r.LogoURL, CoverImageURL: r.CoverImageURL, Phone: r.Phone, Email: r.Email,
		City: r.City, Location: location, Area: r.Area, Street: r.Street,
		BuildingNumber: r.BuildingNumber, Latitude: r.Latitude, Longitude: r.Longitude,
		Categories: make([]RestaurantCategoryResponse, 0, len(r.RestaurantCategories)),
		CreatedAt:  r.CreatedAt, UpdatedAt: r.UpdatedAt,
	}
	for _, c := range r.RestaurantCategories {
		res.Categories = append(res.Categories, NewRestaurantCategoryResponse(c))
	}
	return res
}

func NewRestaurantResponses(list []models.Restaurant) []RestaurantResponse {
	out := make([]RestaurantResponse, 0, len(list))
	for i := range list {
		out = append(out, NewRestaurantResponse(&list[i]))
	}
	return out
}

func NewRestaurantCategoryResponse(c models.RestaurantCategory) RestaurantCategoryResponse {
	return RestaurantCategoryResponse{ID: c.ID, Name: c.Name}
}

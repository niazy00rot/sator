package controller

import (
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"
	"sator.local/backend/internal/service"
)

type RestaurantController struct {
	restaurantService *service.RestaurantService
}

func NewRestaurantController(restaurantService *service.RestaurantService) *RestaurantController {
	return &RestaurantController{
		restaurantService: restaurantService,
	}
}

// ---------- Response DTOs (keep owner details and internals out of responses) ----------

type ProductResponse struct {
	ID                     uuid.UUID `json:"id"`
	Name                   string    `json:"name"`
	Description            *string   `json:"description"`
	Price                  float64   `json:"price"`
	ImageURL               *string   `json:"image_url"`
	PreparationTimeMinutes int       `json:"preparation_time_minutes"`
	IsAvailable            bool      `json:"is_available"`
}

type CategoryResponse struct {
	ID          uuid.UUID         `json:"id"`
	Name        string            `json:"name"`
	Description *string           `json:"description"`
	ImageURL    *string           `json:"image_url"`
	SortOrder   int               `json:"sort_order"`
	Products    []ProductResponse `json:"products"`
}

type RestaurantResponse struct {
	ID             uuid.UUID          `json:"id"`
	Name           string             `json:"name"`
	Description    *string            `json:"description"`
	LogoURL        *string            `json:"logo_url"`
	CoverImageURL  *string            `json:"cover_image_url"`
	Phone          string             `json:"phone"`
	Email          *string            `json:"email"`
	Status         string             `json:"status"`
	IsOpen         bool               `json:"is_open"`
	City           string             `json:"city"`
	Area           string             `json:"area"`
	Street         string             `json:"street"`
	BuildingNumber *string            `json:"building_number"`
	Latitude       *float64           `json:"latitude"`
	Longitude      *float64           `json:"longitude"`
	Categories     []CategoryResponse `json:"categories,omitempty"`
	CreatedAt      time.Time          `json:"created_at"`
}

func toRestaurantResponse(r *models.Restaurant) RestaurantResponse {
	resp := RestaurantResponse{
		ID:             r.ID,
		Name:           r.Name,
		Description:    r.Description,
		LogoURL:        r.LogoURL,
		CoverImageURL:  r.CoverImageURL,
		Phone:          r.Phone,
		Email:          r.Email,
		Status:         r.Status,
		IsOpen:         r.IsOpen,
		City:           r.City,
		Area:           r.Area,
		Street:         r.Street,
		BuildingNumber: r.BuildingNumber,
		Latitude:       r.Latitude,
		Longitude:      r.Longitude,
		CreatedAt:      r.CreatedAt,
	}
	for _, c := range r.Categories {
		cat := CategoryResponse{
			ID:          c.ID,
			Name:        c.Name,
			Description: c.Description,
			ImageURL:    c.ImageURL,
			SortOrder:   c.SortOrder,
			Products:    make([]ProductResponse, 0, len(c.Products)),
		}
		for _, p := range c.Products {
			cat.Products = append(cat.Products, ProductResponse{
				ID:                     p.ID,
				Name:                   p.Name,
				Description:            p.Description,
				Price:                  p.Price,
				ImageURL:               p.ImageURL,
				PreparationTimeMinutes: p.PreparationTimeMinutes,
				IsAvailable:            p.IsAvailable,
			})
		}
		resp.Categories = append(resp.Categories, cat)
	}
	return resp
}

func toRestaurantResponses(list []models.Restaurant) []RestaurantResponse {
	out := make([]RestaurantResponse, 0, len(list))
	for i := range list {
		out = append(out, toRestaurantResponse(&list[i]))
	}
	return out
}

// ---------- Requests ----------

type CreateRestaurantRequest struct {
	OwnerID        *uuid.UUID `json:"owner_id"` // admins only; owners always create for themselves
	Name           string     `json:"name" binding:"required,max=150"`
	Description    *string    `json:"description"`
	LogoURL        *string    `json:"logo_url"`
	CoverImageURL  *string    `json:"cover_image_url"`
	Phone          string     `json:"phone" binding:"required,max=20"`
	Email          *string    `json:"email" binding:"omitempty,email"`
	City           string     `json:"city" binding:"required,max=100"`
	Area           string     `json:"area" binding:"required,max=100"`
	Street         string     `json:"street" binding:"required,max=255"`
	BuildingNumber *string    `json:"building_number" binding:"omitempty,max=30"`
	Latitude       *float64   `json:"latitude" binding:"omitempty,gte=-90,lte=90"`
	Longitude      *float64   `json:"longitude" binding:"omitempty,gte=-180,lte=180"`
}

type UpdateRestaurantRequest struct {
	Name           *string  `json:"name" binding:"omitempty,min=1,max=150"`
	Description    *string  `json:"description"`
	LogoURL        *string  `json:"logo_url"`
	CoverImageURL  *string  `json:"cover_image_url"`
	Phone          *string  `json:"phone" binding:"omitempty,min=1,max=20"`
	Email          *string  `json:"email" binding:"omitempty,email"`
	IsOpen         *bool    `json:"is_open"`
	City           *string  `json:"city" binding:"omitempty,min=1,max=100"`
	Area           *string  `json:"area" binding:"omitempty,min=1,max=100"`
	Street         *string  `json:"street" binding:"omitempty,min=1,max=255"`
	BuildingNumber *string  `json:"building_number" binding:"omitempty,max=30"`
	Latitude       *float64 `json:"latitude" binding:"omitempty,gte=-90,lte=90"`
	Longitude      *float64 `json:"longitude" binding:"omitempty,gte=-180,lte=180"`

	// Admin only.
	Status         *string  `json:"status"`
	CommissionRate *float64 `json:"commission_rate" binding:"omitempty,gte=0,lte=100"`
}

// ---------- Handlers ----------

// Create creates a restaurant. Owners create for themselves; admins may pass owner_id.
func (c *RestaurantController) Create(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}

	var req CreateRestaurantRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid restaurant data",
			"details": err.Error(),
		})
		return
	}

	restaurant, err := c.restaurantService.Create(ctx.Request.Context(), actorID, service.CreateRestaurantInput{
		OwnerID:        req.OwnerID,
		Name:           req.Name,
		Description:    req.Description,
		LogoURL:        req.LogoURL,
		CoverImageURL:  req.CoverImageURL,
		Phone:          req.Phone,
		Email:          req.Email,
		City:           req.City,
		Area:           req.Area,
		Street:         req.Street,
		BuildingNumber: req.BuildingNumber,
		Latitude:       req.Latitude,
		Longitude:      req.Longitude,
	})
	if err != nil {
		c.handleError(ctx, err, "Failed to create restaurant")
		return
	}

	ctx.JSON(http.StatusCreated, gin.H{
		"message": "Restaurant created successfully",
		"data":    toRestaurantResponse(restaurant),
	})
}

// List returns approved restaurants with filters and pagination.
// Query params: city, area, search, is_open, page (default 1), page_size (default 20, max 100).
func (c *RestaurantController) List(ctx *gin.Context) {
	page, pageSize := parsePagination(ctx)

	filter := repository.RestaurantFilter{
		City:     strings.TrimSpace(ctx.Query("city")),
		Area:     strings.TrimSpace(ctx.Query("area")),
		Search:   strings.TrimSpace(ctx.Query("search")),
		Page:     page,
		PageSize: pageSize,
	}
	if raw := ctx.Query("is_open"); raw != "" {
		isOpen, err := strconv.ParseBool(raw)
		if err != nil {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "is_open must be true or false"})
			return
		}
		filter.IsOpen = &isOpen
	}

	restaurants, total, err := c.restaurantService.List(ctx.Request.Context(), filter)
	if err != nil {
		c.handleError(ctx, err, "Failed to retrieve restaurants")
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"message": "Restaurants retrieved successfully",
		"data":    toRestaurantResponses(restaurants),
		"pagination": gin.H{
			"page":      page,
			"page_size": pageSize,
			"total":     total,
		},
	})
}

// Get returns one approved restaurant with its menu.
func (c *RestaurantController) Get(ctx *gin.Context) {
	id, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}

	restaurant, err := c.restaurantService.GetPublic(ctx.Request.Context(), id)
	if err != nil {
		c.handleError(ctx, err, "Failed to retrieve restaurant")
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"message": "Restaurant retrieved successfully",
		"data":    toRestaurantResponse(restaurant),
	})
}

// ListMine returns the authenticated owner's restaurants (any status).
func (c *RestaurantController) ListMine(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}

	restaurants, err := c.restaurantService.ListMine(ctx.Request.Context(), actorID)
	if err != nil {
		c.handleError(ctx, err, "Failed to retrieve restaurants")
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"message": "Restaurants retrieved successfully",
		"data":    toRestaurantResponses(restaurants),
	})
}

// Update applies a partial update. Only fields present in the body change.
func (c *RestaurantController) Update(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	id, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}

	var req UpdateRestaurantRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid restaurant data",
			"details": err.Error(),
		})
		return
	}

	restaurant, err := c.restaurantService.Update(ctx.Request.Context(), actorID, id, service.UpdateRestaurantInput{
		Name:           req.Name,
		Description:    req.Description,
		LogoURL:        req.LogoURL,
		CoverImageURL:  req.CoverImageURL,
		Phone:          req.Phone,
		Email:          req.Email,
		IsOpen:         req.IsOpen,
		City:           req.City,
		Area:           req.Area,
		Street:         req.Street,
		BuildingNumber: req.BuildingNumber,
		Latitude:       req.Latitude,
		Longitude:      req.Longitude,
		Status:         req.Status,
		CommissionRate: req.CommissionRate,
	})
	if err != nil {
		c.handleError(ctx, err, "Failed to update restaurant")
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"message": "Restaurant updated successfully",
		"data":    toRestaurantResponse(restaurant),
	})
}

func (c *RestaurantController) Delete(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	id, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}

	if err := c.restaurantService.Delete(ctx.Request.Context(), actorID, id); err != nil {
		c.handleError(ctx, err, "Failed to delete restaurant")
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "Restaurant deleted successfully"})
}

// ---------- Helpers ----------

func (c *RestaurantController) handleError(ctx *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, service.ErrRestaurantNotFound):
		ctx.JSON(http.StatusNotFound, gin.H{"error": "Restaurant not found"})
	case errors.Is(err, service.ErrRestaurantForbidden):
		ctx.JSON(http.StatusForbidden, gin.H{"error": "You don't have access to this restaurant"})
	case errors.Is(err, service.ErrRestaurantOwnerNotFound):
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Owner not found"})
	case errors.Is(err, service.ErrInvalidRestaurantStatus):
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid restaurant status"})
	default:
		log.Printf("restaurant controller: %s: %v", fallback, err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": fallback})
	}
}

// authenticatedUserID reads the user ID set by middleware.Authenticate.
// On failure it writes the 401 response and returns false.
func authenticatedUserID(ctx *gin.Context) (uuid.UUID, bool) {
	raw, exists := ctx.Get("user_id")
	if !exists {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return uuid.Nil, false
	}
	idString, ok := raw.(string)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid user ID"})
		return uuid.Nil, false
	}
	id, err := uuid.Parse(idString)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid user ID"})
		return uuid.Nil, false
	}
	return id, true
}

func parseUUIDParam(ctx *gin.Context, name string) (uuid.UUID, bool) {
	id, err := uuid.Parse(ctx.Param(name))
	if err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid " + name})
		return uuid.Nil, false
	}
	return id, true
}

func parsePagination(ctx *gin.Context) (page, pageSize int) {
	page, _ = strconv.Atoi(ctx.DefaultQuery("page", "1"))
	pageSize, _ = strconv.Atoi(ctx.DefaultQuery("page_size", "20"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 {
		pageSize = 20
	}
	if pageSize > 100 {
		pageSize = 100
	}
	return page, pageSize
}
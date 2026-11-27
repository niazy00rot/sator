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

type MenuController struct {
	menuService *service.MenuService
}

func NewMenuController(menuService *service.MenuService) *MenuController {
	return &MenuController{
		menuService: menuService,
	}
}

// ---------- Response DTOs ----------

type MenuCategoryResponse struct {
	ID           uuid.UUID `json:"id"`
	RestaurantID uuid.UUID `json:"restaurant_id"`
	Name         string    `json:"name"`
	Description  *string   `json:"description"`
	ImageURL     *string   `json:"image_url"`
	SortOrder    int       `json:"sort_order"`
	IsActive     bool      `json:"is_active"`
	CreatedAt    time.Time `json:"created_at"`
}

// MenuProductResponse embeds ProductResponse (defined in restaurant.go);
// its fields are flattened into the same JSON object.
type MenuProductResponse struct {
	ProductResponse
	RestaurantID uuid.UUID `json:"restaurant_id"`
	CategoryID   uuid.UUID `json:"category_id"`
	CreatedAt    time.Time `json:"created_at"`
}

func toMenuCategoryResponse(c *models.Category) MenuCategoryResponse {
	return MenuCategoryResponse{
		ID:           c.ID,
		RestaurantID: c.RestaurantID,
		Name:         c.Name,
		Description:  c.Description,
		ImageURL:     c.ImageURL,
		SortOrder:    c.SortOrder,
		IsActive:     c.IsActive,
		CreatedAt:    c.CreatedAt,
	}
}

func toMenuProductResponse(p *models.Product) MenuProductResponse {
	return MenuProductResponse{
		ProductResponse: ProductResponse{
			ID:                     p.ID,
			Name:                   p.Name,
			Description:            p.Description,
			Price:                  p.Price,
			ImageURL:               p.ImageURL,
			PreparationTimeMinutes: p.PreparationTimeMinutes,
			IsAvailable:            p.IsAvailable,
		},
		RestaurantID: p.RestaurantID,
		CategoryID:   p.CategoryID,
		CreatedAt:    p.CreatedAt,
	}
}

func toMenuCategoryResponses(list []models.Category) []MenuCategoryResponse {
	out := make([]MenuCategoryResponse, 0, len(list))
	for i := range list {
		out = append(out, toMenuCategoryResponse(&list[i]))
	}
	return out
}

func toMenuProductResponses(list []models.Product) []MenuProductResponse {
	out := make([]MenuProductResponse, 0, len(list))
	for i := range list {
		out = append(out, toMenuProductResponse(&list[i]))
	}
	return out
}

// ---------- Requests ----------

type CreateCategoryRequest struct {
	Name        string  `json:"name" binding:"required,max=100"`
	Description *string `json:"description"`
	ImageURL    *string `json:"image_url"`
	SortOrder   int     `json:"sort_order" binding:"gte=0"`
	IsActive    *bool   `json:"is_active"`
}

type UpdateCategoryRequest struct {
	Name        *string `json:"name" binding:"omitempty,min=1,max=100"`
	Description *string `json:"description"`
	ImageURL    *string `json:"image_url"`
	SortOrder   *int    `json:"sort_order" binding:"omitempty,gte=0"`
	IsActive    *bool   `json:"is_active"`
}

type CreateProductRequest struct {
	CategoryID             uuid.UUID `json:"category_id" binding:"required"`
	Name                   string    `json:"name" binding:"required,max=150"`
	Description            *string   `json:"description"`
	Price                  float64   `json:"price" binding:"required,gt=0"`
	ImageURL               *string   `json:"image_url"`
	PreparationTimeMinutes int       `json:"preparation_time_minutes" binding:"gte=0,lte=600"`
	IsAvailable            *bool     `json:"is_available"`
}

type UpdateProductRequest struct {
	CategoryID             *uuid.UUID `json:"category_id"`
	Name                   *string    `json:"name" binding:"omitempty,min=1,max=150"`
	Description            *string    `json:"description"`
	Price                  *float64   `json:"price" binding:"omitempty,gt=0"`
	ImageURL               *string    `json:"image_url"`
	PreparationTimeMinutes *int       `json:"preparation_time_minutes" binding:"omitempty,gte=0,lte=600"`
	IsAvailable            *bool      `json:"is_available"`
}

// ---------- Public handlers ----------

func (c *MenuController) ListCategories(ctx *gin.Context) {
	restaurantID, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}

	categories, err := c.menuService.ListCategories(ctx.Request.Context(), restaurantID)
	if err != nil {
		c.handleError(ctx, err, "Failed to retrieve categories")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{
		"message": "Categories retrieved successfully",
		"data":    toMenuCategoryResponses(categories),
	})
}

// ListProducts query params: category_id, is_available, search, page, page_size.
func (c *MenuController) ListProducts(ctx *gin.Context) {
	restaurantID, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}
	filter, ok := parseProductFilter(ctx)
	if !ok {
		return
	}

	products, total, err := c.menuService.ListProducts(ctx.Request.Context(), restaurantID, filter)
	if err != nil {
		c.handleError(ctx, err, "Failed to retrieve products")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{
		"message": "Products retrieved successfully",
		"data":    toMenuProductResponses(products),
		"pagination": gin.H{
			"page":      filter.Page,
			"page_size": filter.PageSize,
			"total":     total,
		},
	})
}

func (c *MenuController) GetProduct(ctx *gin.Context) {
	productID, ok := parseUUIDParam(ctx, "productId")
	if !ok {
		return
	}

	product, err := c.menuService.GetProduct(ctx.Request.Context(), productID)
	if err != nil {
		c.handleError(ctx, err, "Failed to retrieve product")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{
		"message": "Product retrieved successfully",
		"data":    toMenuProductResponse(product),
	})
}

// ---------- Manager handlers (owner/admin) ----------

func (c *MenuController) ManageListCategories(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	restaurantID, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}

	categories, err := c.menuService.ManageListCategories(ctx.Request.Context(), actorID, restaurantID)
	if err != nil {
		c.handleError(ctx, err, "Failed to retrieve categories")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{
		"message": "Categories retrieved successfully",
		"data":    toMenuCategoryResponses(categories),
	})
}

func (c *MenuController) ManageListProducts(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	restaurantID, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}
	filter, ok := parseProductFilter(ctx)
	if !ok {
		return
	}

	products, total, err := c.menuService.ManageListProducts(ctx.Request.Context(), actorID, restaurantID, filter)
	if err != nil {
		c.handleError(ctx, err, "Failed to retrieve products")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{
		"message": "Products retrieved successfully",
		"data":    toMenuProductResponses(products),
		"pagination": gin.H{
			"page":      filter.Page,
			"page_size": filter.PageSize,
			"total":     total,
		},
	})
}

func (c *MenuController) CreateCategory(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	restaurantID, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}

	var req CreateCategoryRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid category data", "details": err.Error()})
		return
	}

	category, err := c.menuService.CreateCategory(ctx.Request.Context(), actorID, restaurantID, service.CreateCategoryInput{
		Name:        req.Name,
		Description: req.Description,
		ImageURL:    req.ImageURL,
		SortOrder:   req.SortOrder,
		IsActive:    req.IsActive,
	})
	if err != nil {
		c.handleError(ctx, err, "Failed to create category")
		return
	}
	ctx.JSON(http.StatusCreated, gin.H{
		"message": "Category created successfully",
		"data":    toMenuCategoryResponse(category),
	})
}

func (c *MenuController) UpdateCategory(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	categoryID, ok := parseUUIDParam(ctx, "categoryId")
	if !ok {
		return
	}

	var req UpdateCategoryRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid category data", "details": err.Error()})
		return
	}

	category, err := c.menuService.UpdateCategory(ctx.Request.Context(), actorID, categoryID, service.UpdateCategoryInput{
		Name:        req.Name,
		Description: req.Description,
		ImageURL:    req.ImageURL,
		SortOrder:   req.SortOrder,
		IsActive:    req.IsActive,
	})
	if err != nil {
		c.handleError(ctx, err, "Failed to update category")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{
		"message": "Category updated successfully",
		"data":    toMenuCategoryResponse(category),
	})
}

func (c *MenuController) DeleteCategory(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	categoryID, ok := parseUUIDParam(ctx, "categoryId")
	if !ok {
		return
	}

	if err := c.menuService.DeleteCategory(ctx.Request.Context(), actorID, categoryID); err != nil {
		c.handleError(ctx, err, "Failed to delete category")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"message": "Category deleted successfully"})
}

func (c *MenuController) CreateProduct(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	restaurantID, ok := parseUUIDParam(ctx, "id")
	if !ok {
		return
	}

	var req CreateProductRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid product data", "details": err.Error()})
		return
	}

	product, err := c.menuService.CreateProduct(ctx.Request.Context(), actorID, restaurantID, service.CreateProductInput{
		CategoryID:             req.CategoryID,
		Name:                   req.Name,
		Description:            req.Description,
		Price:                  req.Price,
		ImageURL:               req.ImageURL,
		PreparationTimeMinutes: req.PreparationTimeMinutes,
		IsAvailable:            req.IsAvailable,
	})
	if err != nil {
		c.handleError(ctx, err, "Failed to create product")
		return
	}
	ctx.JSON(http.StatusCreated, gin.H{
		"message": "Product created successfully",
		"data":    toMenuProductResponse(product),
	})
}

func (c *MenuController) UpdateProduct(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	productID, ok := parseUUIDParam(ctx, "productId")
	if !ok {
		return
	}

	var req UpdateProductRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid product data", "details": err.Error()})
		return
	}

	product, err := c.menuService.UpdateProduct(ctx.Request.Context(), actorID, productID, service.UpdateProductInput{
		CategoryID:             req.CategoryID,
		Name:                   req.Name,
		Description:            req.Description,
		Price:                  req.Price,
		ImageURL:               req.ImageURL,
		PreparationTimeMinutes: req.PreparationTimeMinutes,
		IsAvailable:            req.IsAvailable,
	})
	if err != nil {
		c.handleError(ctx, err, "Failed to update product")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{
		"message": "Product updated successfully",
		"data":    toMenuProductResponse(product),
	})
}

func (c *MenuController) DeleteProduct(ctx *gin.Context) {
	actorID, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}
	productID, ok := parseUUIDParam(ctx, "productId")
	if !ok {
		return
	}

	if err := c.menuService.DeleteProduct(ctx.Request.Context(), actorID, productID); err != nil {
		c.handleError(ctx, err, "Failed to delete product")
		return
	}
	ctx.JSON(http.StatusOK, gin.H{"message": "Product deleted successfully"})
}

// ---------- Helpers ----------

func (c *MenuController) handleError(ctx *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, service.ErrRestaurantNotFound):
		ctx.JSON(http.StatusNotFound, gin.H{"error": "Restaurant not found"})
	case errors.Is(err, service.ErrRestaurantForbidden):
		ctx.JSON(http.StatusForbidden, gin.H{"error": "You don't have access to this restaurant"})
	case errors.Is(err, service.ErrCategoryNotFound):
		ctx.JSON(http.StatusNotFound, gin.H{"error": "Category not found"})
	case errors.Is(err, service.ErrProductNotFound):
		ctx.JSON(http.StatusNotFound, gin.H{"error": "Product not found"})
	case errors.Is(err, service.ErrInvalidCategory):
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Category does not belong to this restaurant"})
	case errors.Is(err, service.ErrCategoryNotEmpty):
		ctx.JSON(http.StatusConflict, gin.H{
			"error": "Category still has products. Move or delete them, or set is_active to false instead",
		})
	default:
		log.Printf("menu controller: %s: %v", fallback, err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": fallback})
	}
}

// parseProductFilter reads category_id, is_available, search, page and page_size.
// On invalid input it writes a 400 and returns false.
func parseProductFilter(ctx *gin.Context) (repository.ProductFilter, bool) {
	page, pageSize := parsePagination(ctx)
	filter := repository.ProductFilter{
		Search:   strings.TrimSpace(ctx.Query("search")),
		Page:     page,
		PageSize: pageSize,
	}

	if raw := ctx.Query("category_id"); raw != "" {
		id, err := uuid.Parse(raw)
		if err != nil {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid category_id"})
			return filter, false
		}
		filter.CategoryID = &id
	}
	if raw := ctx.Query("is_available"); raw != "" {
		available, err := strconv.ParseBool(raw)
		if err != nil {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "is_available must be true or false"})
			return filter, false
		}
		filter.IsAvailable = &available
	}
	return filter, true
}
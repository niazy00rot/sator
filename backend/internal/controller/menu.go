package controller

import (
	"net/http"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

type MenuController struct {
	actorResolver
	svc *service.MenuService
}

func NewMenuController(svc *service.MenuService, authz PermissionChecker) *MenuController {
	return &MenuController{actorResolver: actorResolver{authz: authz}, svc: svc}
}


func (h *MenuController) GetMenu(c *gin.Context) {
	rid, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	actor, ok := h.optional(c)
	if !ok {
		return
	}
	cats, err := h.svc.GetMenu(c.Request.Context(), rid, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewMenuCategoryResponses(cats))
}

func (h *MenuController) ListCategories(c *gin.Context) {
	rid, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	actor, ok := h.optional(c)
	if !ok {
		return
	}
	cats, err := h.svc.ListCategories(c.Request.Context(), rid, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewMenuCategoryResponses(cats))
}

func (h *MenuController) CreateCategory(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	rid, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.CreateMenuCategoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	cat, err := h.svc.CreateCategory(c.Request.Context(), rid, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, dto.NewMenuCategoryResponse(cat))
}

func (h *MenuController) UpdateCategory(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateMenuCategoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	cat, err := h.svc.UpdateCategory(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewMenuCategoryResponse(cat))
}

func (h *MenuController) DeleteCategory(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	if err := h.svc.DeleteCategory(c.Request.Context(), id, actor); err != nil {
		respondError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}


func (h *MenuController) ListProducts(c *gin.Context) {
	rid, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var q dto.ProductListQuery
	if err := c.ShouldBindQuery(&q); err != nil {
		bindError(c, err)
		return
	}
	q.Normalize()
	actor, ok := h.optional(c)
	if !ok {
		return
	}
	items, total, err := h.svc.ListProducts(c.Request.Context(), rid, actor, q)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.ProductResponse]{
		Items: dto.NewProductResponses(items), Page: q.Page, PageSize: q.PageSize, Total: total,
	})
}

func (h *MenuController) GetProduct(c *gin.Context) {
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	actor, ok := h.optional(c)
	if !ok {
		return
	}
	p, err := h.svc.GetProduct(c.Request.Context(), id, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	res := dto.NewProductResponse(p)
	c.JSON(http.StatusOK, res)
}

func (h *MenuController) CreateProduct(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	rid, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.CreateProductRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	p, err := h.svc.CreateProduct(c.Request.Context(), rid, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, dto.NewProductResponse(p))
}

func (h *MenuController) UpdateProduct(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateProductRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	p, err := h.svc.UpdateProduct(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewProductResponse(p))
}

func (h *MenuController) SetAvailability(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.SetAvailabilityRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	p, err := h.svc.SetAvailability(c.Request.Context(), id, actor, *req.IsAvailable)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewProductResponse(p))
}

func (h *MenuController) DeleteProduct(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	if err := h.svc.DeleteProduct(c.Request.Context(), id, actor); err != nil {
		respondError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// ---------- product images ----------

// UploadProductImage handles multipart image upload for a product.
// The file comes in the "image" form field.
func (h *MenuController) UploadProductImage(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	fh, err := c.FormFile("image")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "image file is required (multipart field \"image\")"})
		return
	}
	p, err := h.svc.UploadProductImage(c.Request.Context(), id, actor, fh)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewProductResponse(p))
}

func (h *MenuController) DeleteProductImage(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	p, err := h.svc.DeleteProductImage(c.Request.Context(), id, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewProductResponse(p))
}
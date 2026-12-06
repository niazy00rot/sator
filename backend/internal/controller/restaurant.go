package controller

import (
	"net/http"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

type RestaurantController struct {
	actorResolver
	svc *service.RestaurantService
}

func NewRestaurantController(svc *service.RestaurantService, authz PermissionChecker) *RestaurantController {
	return &RestaurantController{actorResolver: actorResolver{authz: authz}, svc: svc}
}

func (h *RestaurantController) List(c *gin.Context) {
	var q dto.RestaurantListQuery
	if err := c.ShouldBindQuery(&q); err != nil {
		bindError(c, err)
		return
	}
	q.Normalize()
	actor, ok := h.optional(c)
	if !ok {
		return
	}
	items, total, err := h.svc.List(c.Request.Context(), q, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	pageSize := q.PageSize
	if q.All {
		q.Page = 1
		pageSize = len(items)
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.RestaurantResponse]{
		Items:    dto.NewRestaurantResponses(items, actor != nil && actor.IsAdmin),
		Page:     q.Page,
		PageSize: pageSize,
		Total:    total,
	})
}

func (h *RestaurantController) ListMine(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var p dto.Pagination
	if err := c.ShouldBindQuery(&p); err != nil {
		bindError(c, err)
		return
	}
	p.Normalize()
	items, total, err := h.svc.ListMine(c.Request.Context(), actor, p)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.RestaurantResponse]{
		Items: dto.NewRestaurantResponses(items, true),
		Page:  p.Page, PageSize: p.PageSize, Total: total,
	})
}

func (h *RestaurantController) Get(c *gin.Context) {
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	actor, ok := h.optional(c)
	if !ok {
		return
	}
	r, manage, err := h.svc.GetByID(c.Request.Context(), id, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewRestaurantResponse(r, manage))
}

func (h *RestaurantController) Create(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var req dto.CreateRestaurantRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	r, err := h.svc.Create(c.Request.Context(), actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, dto.NewRestaurantResponse(r, true))
}

func (h *RestaurantController) Update(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateRestaurantRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	r, err := h.svc.Update(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewRestaurantResponse(r, true))
}

func (h *RestaurantController) SetOpen(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.SetOpenRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	r, err := h.svc.SetOpen(c.Request.Context(), id, actor, *req.IsOpen)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewRestaurantResponse(r, true))
}

func (h *RestaurantController) UpdateStatus(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateRestaurantStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	r, err := h.svc.UpdateStatus(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewRestaurantResponse(r, true))
}

func (h *RestaurantController) Delete(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	if err := h.svc.Delete(c.Request.Context(), id, actor); err != nil {
		respondError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// ---------- restaurant images ----------

// UploadLogo handles multipart logo upload for a restaurant.
// The file comes in the "image" form field.
func (h *RestaurantController) UploadLogo(c *gin.Context) {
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
	r, err := h.svc.UploadLogo(c.Request.Context(), id, actor, fh)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewRestaurantResponse(r, true))
}

func (h *RestaurantController) DeleteLogo(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	r, err := h.svc.DeleteLogo(c.Request.Context(), id, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewRestaurantResponse(r, true))
}

// UploadCover handles multipart cover image upload for a restaurant.
// The file comes in the "image" form field.
func (h *RestaurantController) UploadCover(c *gin.Context) {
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
	r, err := h.svc.UploadCover(c.Request.Context(), id, actor, fh)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewRestaurantResponse(r, true))
}

func (h *RestaurantController) DeleteCover(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	r, err := h.svc.DeleteCover(c.Request.Context(), id, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewRestaurantResponse(r, true))
}


func (h *RestaurantController) ListCategories(c *gin.Context) {
	cats, err := h.svc.ListCategories(c.Request.Context())
	if err != nil {
		respondError(c, err)
		return
	}
	out := make([]dto.RestaurantCategoryResponse, 0, len(cats))
	for _, cat := range cats {
		out = append(out, dto.NewRestaurantCategoryResponse(cat))
	}
	c.JSON(http.StatusOK, out)
}

func (h *RestaurantController) CreateCategory(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var req dto.CreateRestaurantCategoryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	cat, err := h.svc.CreateCategory(c.Request.Context(), actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, dto.NewRestaurantCategoryResponse(*cat))
}

func (h *RestaurantController) DeleteCategory(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	if err := h.svc.DeleteCategory(c.Request.Context(), actor, id); err != nil {
		respondError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}
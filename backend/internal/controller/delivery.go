package controller

import (
	"net/http"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

type DeliveryController struct {
	actorResolver
	svc *service.DeliveryService
}

func NewDeliveryController(svc *service.DeliveryService, authz PermissionChecker) *DeliveryController {
	return &DeliveryController{actorResolver: actorResolver{authz: authz}, svc: svc}
}

func (h *DeliveryController) GetDelivery(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	d, err := h.svc.GetDelivery(c.Request.Context(), id, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewDeliveryResponse(d))
}

func (h *DeliveryController) ListAssigned(c *gin.Context) {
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
	items, total, err := h.svc.ListAssigned(c.Request.Context(), actor, p)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.DeliveryResponse]{
		Items: dto.NewDeliveryResponses(items), Page: p.Page, PageSize: p.PageSize, Total: total,
	})
}

func (h *DeliveryController) ListAvailableOrders(c *gin.Context) {
	_, ok := h.required(c)
	if !ok {
		return
	}
	var p dto.Pagination
	if err := c.ShouldBindQuery(&p); err != nil {
		bindError(c, err)
		return
	}
	p.Normalize()
	items, total, err := h.svc.ListAvailableOrders(c.Request.Context(), p)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.OrderResponse]{
		Items: dto.NewOrderResponses(items), Page: p.Page, PageSize: p.PageSize, Total: total,
	})
}

func (h *DeliveryController) ClaimOrder(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	order, err := h.svc.ClaimOrder(c.Request.Context(), id, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewOrderResponse(order))
}

func (h *DeliveryController) UpdateOrderProgress(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateOrderProgressRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	d, err := h.svc.UpdateOrderProgress(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewOrderProgressResponse(d))
}

func (h *DeliveryController) UpdateLocation(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateDeliveryLocationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	d, err := h.svc.UpdateLocation(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewDeliveryResponse(d))
}

package controller

import (
	"net/http"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

type OrderController struct {
	actorResolver
	svc *service.OrderService
}

func NewOrderController(svc *service.OrderService, authz PermissionChecker) *OrderController {
	return &OrderController{actorResolver: actorResolver{authz: authz}, svc: svc}
}

func (h *OrderController) CreateOrder(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var req dto.CreateOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	order, err := h.svc.CreateOrder(c.Request.Context(), actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, dto.NewOrderResponse(order))
}

func (h *OrderController) GetOrder(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	order, err := h.svc.GetOrder(c.Request.Context(), id, actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewOrderResponse(order))
}

func (h *OrderController) ListMine(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var q dto.OrderListQuery
	if err := c.ShouldBindQuery(&q); err != nil {
		bindError(c, err)
		return
	}
	q.Normalize()
	items, total, err := h.svc.ListMine(c.Request.Context(), actor, q)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.OrderResponse]{
		Items: dto.NewOrderResponses(items), Page: q.Page, PageSize: q.PageSize, Total: total,
	})
}

func (h *OrderController) ListRestaurantOrders(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var q dto.OrderListQuery
	if err := c.ShouldBindQuery(&q); err != nil {
		bindError(c, err)
		return
	}
	q.Normalize()
	items, total, err := h.svc.ListRestaurantOrders(c.Request.Context(), actor, q)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.OrderResponse]{
		Items: dto.NewOrderResponses(items), Page: q.Page, PageSize: q.PageSize, Total: total,
	})
}

func (h *OrderController) ListAll(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var q dto.OrderListQuery
	if err := c.ShouldBindQuery(&q); err != nil {
		bindError(c, err)
		return
	}
	q.Normalize()
	items, total, err := h.svc.ListAll(c.Request.Context(), actor, q)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.OrderResponse]{
		Items: dto.NewOrderResponses(items), Page: q.Page, PageSize: q.PageSize, Total: total,
	})
}

func (h *OrderController) UpdateStatus(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateOrderStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	order, err := h.svc.UpdateStatus(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewOrderResponse(order))
}

func (h *OrderController) Cancel(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.CancelOrderRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	order, err := h.svc.Cancel(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewOrderResponse(order))
}

func (h *OrderController) AssignDelivery(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.AssignDeliveryRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	order, err := h.svc.AssignDelivery(c.Request.Context(), id, actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewOrderResponse(order))
}

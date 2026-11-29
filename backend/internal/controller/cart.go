package controller

import (
	"net/http"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

type CartController struct {
	actorResolver
	svc *service.CartService
}

func NewCartController(svc *service.CartService, authz PermissionChecker) *CartController {
	return &CartController{actorResolver: actorResolver{authz: authz}, svc: svc}
}

func (h *CartController) GetCart(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	cart, err := h.svc.GetCart(c.Request.Context(), actor)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewCartResponse(cart))
}

func (h *CartController) AddItem(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var req dto.AddCartItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	cart, err := h.svc.AddItem(c.Request.Context(), actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewCartResponse(cart))
}

func (h *CartController) UpdateItem(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateCartItemRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	cart, err := h.svc.UpdateItem(c.Request.Context(), actor, id, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.NewCartResponse(cart))
}

func (h *CartController) RemoveItem(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	if err := h.svc.RemoveItem(c.Request.Context(), actor, id); err != nil {
		respondError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *CartController) ClearCart(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	if err := h.svc.ClearCart(c.Request.Context(), actor); err != nil {
		respondError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *CartController) Checkout(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	var req dto.CheckoutRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	order, err := h.svc.Checkout(c.Request.Context(), actor, req)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, dto.NewOrderResponse(order))
}

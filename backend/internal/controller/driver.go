package controller

import (
	"net/http"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

type DriverController struct {
	actorResolver
	svc *service.DriverService
}

func NewDriverController(svc *service.DriverService, authz PermissionChecker) *DriverController {
	return &DriverController{actorResolver: actorResolver{authz: authz}, svc: svc}
}

func (h *DriverController) ListDrivers(c *gin.Context) {
	if _, ok := h.required(c); !ok {
		return
	}
	var p dto.Pagination
	if err := c.ShouldBindQuery(&p); err != nil {
		bindError(c, err)
		return
	}
	p.Normalize()
	drivers, total, err := h.svc.ListDrivers(c.Request.Context(), p)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.DriverResponse]{
		Items:    drivers,
		Page:     p.Page,
		PageSize: p.PageSize,
		Total:    total,
	})
}

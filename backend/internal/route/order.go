package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

func RegisterOrderRoutes(api *gin.RouterGroup, h *controller.OrderController, authz middleware.PermissionChecker) {
	createOrder := middleware.RequirePermission(authz, service.PermOrderCreate)
	readOwn := middleware.RequirePermission(authz, service.PermOrderReadOwn)
	readRestaurant := middleware.RequirePermission(authz, service.PermOrderReadRestaurant)
	readAll := middleware.RequirePermission(authz, service.PermAdminOrderRead)

	priv := api.Group("", middleware.Authenticate())
	{
		priv.POST("/orders", createOrder, h.CreateOrder)
		priv.GET("/orders/mine", readOwn, h.ListMine)
		priv.GET("/orders/restaurant/mine", readRestaurant, h.ListRestaurantOrders)
		priv.GET("/admin/orders", readAll, h.ListAll)
		priv.GET("/orders/:id", h.GetOrder)
		priv.PATCH("/orders/:id/status", h.UpdateStatus)
		priv.POST("/orders/:id/cancel", h.Cancel)
		priv.POST("/orders/:id/assign-delivery", h.AssignDelivery)
	}
}

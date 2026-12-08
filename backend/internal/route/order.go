package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

func RegisterOrderRoutes(api *gin.RouterGroup, h *controller.OrderController, authz middleware.PermissionChecker, loadUser middleware.UserStatusLoader) {
	createOrder := middleware.RequirePermission(authz, service.PermOrderCreate)
	readOwn := middleware.RequirePermission(authz, service.PermOrderReadOwn)
	readRestaurant := middleware.RequirePermission(authz, service.PermOrderReadRestaurant)
	readAll := middleware.RequirePermission(authz, service.PermAdminOrderRead)
	// Each of these actions is reachable by different roles through
	// different permissions; any one of them grants access and the service
	// layer still enforces ownership and the role/state rules.
	readOrder := middleware.RequireAnyPermission(authz,
		service.PermOrderReadOwn,
		service.PermOrderReadRestaurant,
		service.PermOrderReadAssigned,
		service.PermAdminOrderRead,
	)
	updateOrderStatus := middleware.RequireAnyPermission(authz,
		service.PermOrderUpdateRestaurant,
		service.PermOrderUpdateDelivery,
		service.PermAdminOrderUpdate,
	)
	cancelOrder := middleware.RequireAnyPermission(authz,
		service.PermOrderCancelOwn,
		service.PermOrderUpdateRestaurant,
		service.PermAdminOrderUpdate,
	)
	assignDelivery := middleware.RequireAnyPermission(authz,
		service.PermOrderUpdateRestaurant,
		service.PermAdminDeliveryManage,
	)

	priv := api.Group("", middleware.Authenticate(loadUser))
	{
		priv.POST("/orders", createOrder, h.CreateOrder)
		priv.GET("/orders/mine", readOwn, h.ListMine)
		priv.GET("/orders/restaurant/mine", readRestaurant, h.ListRestaurantOrders)
		priv.GET("/admin/orders", readAll, h.ListAll)
		priv.GET("/orders/:id", readOrder, h.GetOrder)
		priv.PATCH("/orders/:id/status", updateOrderStatus, h.UpdateStatus)
		priv.POST("/orders/:id/cancel", cancelOrder, h.Cancel)
		priv.POST("/orders/:id/assign-delivery", assignDelivery, h.AssignDelivery)
	}
}

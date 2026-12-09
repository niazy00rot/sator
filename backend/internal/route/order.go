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
	cancelOrder := middleware.RequireAnyPermission(authz,
		service.PermOrderCancelOwn,
		service.PermOrderUpdateRestaurant,
		service.PermAdminOrderUpdate,
	)
	assignDelivery := middleware.RequireAnyPermission(authz,
		service.PermOrderUpdateRestaurant,
		service.PermAdminDeliveryManage,
	)

	priv := api.Group("", middleware.Authenticate(loadUser, middleware.RoleCustomer))
	{
		priv.POST("/orders", createOrder, h.CreateOrder)
		priv.GET("/orders/mine", readOwn, h.ListMine)
	}

	restaurant := api.Group("", middleware.Authenticate(loadUser, middleware.RoleRestaurant))
	{
		restaurant.GET("/orders/restaurant/mine", readRestaurant, h.ListRestaurantOrders)
	}

	admin := api.Group("", middleware.Authenticate(loadUser, middleware.RoleAdmin))
	{
		admin.GET("/admin/orders", readAll, h.ListAll)
	}

	// Reading one order is shared by customer, restaurant, admin and the
	// assigned driver: the middleware tries the allowed roles in order,
	// and an Origin that identifies one app only counts that app's
	// session, so a request from one app is never authenticated as
	// another app's user.
	shared := api.Group("", middleware.Authenticate(loadUser, middleware.RoleCustomer, middleware.RoleRestaurant, middleware.RoleAdmin, middleware.RoleDriver))
	{
		shared.GET("/orders/:id", readOrder, h.GetOrder)
	}

	cancel := api.Group("", middleware.Authenticate(loadUser, middleware.RoleCustomer, middleware.RoleRestaurant, middleware.RoleAdmin))
	{
		cancel.POST("/orders/:id/cancel", cancelOrder, h.Cancel)
	}

	assign := api.Group("", middleware.Authenticate(loadUser, middleware.RoleRestaurant, middleware.RoleAdmin))
	{
		assign.POST("/orders/:id/assign-delivery", assignDelivery, h.AssignDelivery)
	}
}

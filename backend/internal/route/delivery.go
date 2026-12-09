package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

func RegisterDeliveryRoutes(api *gin.RouterGroup, h *controller.DeliveryController, authz middleware.PermissionChecker, loadUser middleware.UserStatusLoader) {
	readAssigned := middleware.RequirePermission(authz, service.PermDeliveryReadAssigned)
	updateLocation := middleware.RequirePermission(authz, service.PermDeliveryUpdateLocation)
	// Viewing a delivery: the assigned driver, the restaurant owner, or an
	// admin (via admin.delivery.manage). The service still checks the
	// assignment/ownership on top of this.
	readDelivery := middleware.RequireAnyPermission(authz,
		service.PermDeliveryReadAssigned,
		service.PermOrderReadRestaurant,
		service.PermAdminDeliveryManage,
	)
	// Driver progress updates change the linked order's status.
	updateOrderProgress := middleware.RequireAnyPermission(authz,
		service.PermDeliveryUpdateStatus,
		service.PermOrderUpdateDelivery,
	)

	priv := api.Group("", middleware.Authenticate(loadUser, middleware.RoleDriver))
	{
		priv.GET("/deliveries/assigned", readAssigned, h.ListAssigned)
		priv.GET("/deliveries/available", readAssigned, h.ListAvailableOrders)
		priv.POST("/orders/:id/claim", middleware.RequirePermission(authz, service.PermDeliveryUpdateStatus), h.ClaimOrder)
		priv.PATCH("/deliveries/:id/location", updateLocation, h.UpdateLocation)
	}

	// Viewing a delivery is shared: the assigned driver, the restaurant
	// owner, or an admin. The service still checks the
	// assignment/ownership on top of this.
	view := api.Group("", middleware.Authenticate(loadUser, middleware.RoleDriver, middleware.RoleRestaurant, middleware.RoleAdmin))
	{
		view.GET("/deliveries/:id", readDelivery, h.GetDelivery)
	}

	// Only the assigned driver can progress their delivery.
	progress := api.Group("", middleware.Authenticate(loadUser, middleware.RoleDriver))
	{
		progress.PATCH("/deliveries/:id/status", updateOrderProgress, h.UpdateOrderProgress)
	}
}

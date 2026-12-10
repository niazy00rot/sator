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
	readDelivery := middleware.RequireAnyPermission(authz,
		service.PermDeliveryReadAssigned,
		service.PermOrderReadRestaurant,
		service.PermAdminDeliveryManage,
	)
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

	view := api.Group("", middleware.Authenticate(loadUser, middleware.RoleDriver, middleware.RoleRestaurant, middleware.RoleAdmin))
	{
		view.GET("/deliveries/:id", readDelivery, h.GetDelivery)
	}

	progress := api.Group("", middleware.Authenticate(loadUser, middleware.RoleDriver))
	{
		progress.PATCH("/deliveries/:id/status", updateOrderProgress, h.UpdateOrderProgress)
	}
}

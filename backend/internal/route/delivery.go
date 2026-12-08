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
	// Updating a delivery's status also moves the order status, so the
	// order-side permission counts too.
	updateStatus := middleware.RequireAnyPermission(authz,
		service.PermDeliveryUpdateStatus,
		service.PermOrderUpdateDelivery,
	)

	priv := api.Group("", middleware.Authenticate(loadUser))
	{
		priv.GET("/deliveries/assigned", readAssigned, h.ListAssigned)
		priv.GET("/deliveries/:id", readDelivery, h.GetDelivery)
		priv.PATCH("/deliveries/:id/status", updateStatus, h.UpdateStatus)
		priv.PATCH("/deliveries/:id/location", updateLocation, h.UpdateLocation)
	}
}

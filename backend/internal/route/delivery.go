package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

// RegisterDeliveryRoutes wires the delivery endpoints. GetDelivery has no
// single RequirePermission because it is visible to the assigned driver, the
// restaurant owner, and admins; the service authorizes it per role.
func RegisterDeliveryRoutes(api *gin.RouterGroup, h *controller.DeliveryController, authz middleware.PermissionChecker) {
	readAssigned := middleware.RequirePermission(authz, service.PermDeliveryReadAssigned)
	updateStatus := middleware.RequirePermission(authz, service.PermDeliveryUpdateStatus)
	updateLocation := middleware.RequirePermission(authz, service.PermDeliveryUpdateLocation)

	priv := api.Group("", middleware.Authenticate())
	{
		priv.GET("/deliveries/assigned", readAssigned, h.ListAssigned)
		priv.GET("/deliveries/:id", h.GetDelivery)
		priv.PATCH("/deliveries/:id/status", updateStatus, h.UpdateStatus)
		priv.PATCH("/deliveries/:id/location", updateLocation, h.UpdateLocation)
	}
}

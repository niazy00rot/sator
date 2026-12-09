package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

func RegisterDriverRoutes(api *gin.RouterGroup, h *controller.DriverController, authz middleware.PermissionChecker, loadUser middleware.UserStatusLoader) {
	// Restaurant owners need the driver list to assign deliveries;
	// admins hold every permission, so this covers both.
	canAssign := middleware.RequirePermission(authz, service.PermOrderUpdateRestaurant)

	priv := api.Group("", middleware.Authenticate(loadUser, middleware.RoleRestaurant, middleware.RoleAdmin))
	{
		priv.GET("/drivers", canAssign, h.ListDrivers)
	}
}

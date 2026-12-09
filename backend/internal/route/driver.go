package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

func RegisterDriverRoutes(api *gin.RouterGroup, h *controller.DriverController, authz middleware.PermissionChecker, loadUser middleware.UserStatusLoader) {
	canManage := middleware.RequirePermission(authz, service.PermAdminDeliveryManage)

	priv := api.Group("", middleware.Authenticate(loadUser, middleware.RoleAdmin))
	{
		priv.GET("/drivers", canManage, h.ListDrivers)
	}
}

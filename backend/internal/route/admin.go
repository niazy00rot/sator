package route

import (
	"github.com/gin-gonic/gin"
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"
)

func RegisterAdminRoutes(api *gin.RouterGroup, h *controller.AdminController, authz middleware.PermissionChecker, loadUser middleware.UserStatusLoader) {
	readUsers := middleware.RequirePermission(authz, service.PermAdminUserRead)
	updateUsers := middleware.RequirePermission(authz, service.PermAdminUserUpdate)
	origin := middleware.RequireAllowedOrigin()

	admin := api.Group("/admin", middleware.Authenticate(loadUser, middleware.RoleAdmin))
	{
		admin.GET("/users", readUsers, h.ListUsers)
		admin.POST("/users", origin, h.CreateUser)
		admin.PATCH("/users/:id", origin, updateUsers, h.UpdateUser)
	}
}

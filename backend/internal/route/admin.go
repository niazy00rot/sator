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
	// State-changing endpoints get the same Origin check as the auth
	// routes: these are cookie-auth endpoints, so a cross-site form
	// must not be able to drive them.
	origin := middleware.RequireAllowedOrigin()

	admin := api.Group("/admin", middleware.Authenticate(loadUser, middleware.RoleAdmin))
	{
		admin.GET("/users", readUsers, h.ListUsers)
		// admin.user.create is provisioned by the seed but not enforced
		// yet: it only exists in a database after the next db-reset, and
		// RequirePermission would 403 every caller until then. The admin
		// role gate above is the enforcement for creation until the
		// permission exists; see PermAdminUserCreate.
		admin.POST("/users", origin, h.CreateUser)
		admin.PATCH("/users/:id", origin, updateUsers, h.UpdateUser)
	}
}

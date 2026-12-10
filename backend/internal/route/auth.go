package route

import (
	"github.com/gin-gonic/gin"
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"
)

func RegisterAuthRouter(
	router *gin.RouterGroup,
	authController *controller.AuthController,
	authz middleware.PermissionChecker,
	loadUser middleware.UserStatusLoader,
) {
	updateProfile := middleware.RequirePermission(authz, service.PermProfileUpdate)
	authenticateRole := middleware.AuthenticateForRoleParam(loadUser)
	origin := middleware.RequireAllowedOrigin()
	authRouters := router.Group("/auth")
	{
		authRouters.POST("/register", origin, authController.Register)
		authRouters.POST("/forgot-password", origin, authController.ForgotPassword)
		authRouters.POST("/reset-password", origin, authController.ResetPassword)

		role := authRouters.Group("/:role")
		{
			role.POST("/login", origin, authController.Login)
			role.POST("/refresh", origin, authController.Refresh)
			role.POST("/logout", origin, authController.Logout)
			role.POST("/change-password", authenticateRole, origin, authController.ChangePassword)
			role.GET("/me", authenticateRole, authController.GetMe)
			role.PATCH("/me", authenticateRole, origin, updateProfile, authController.UpdateMe)
		}
	}
}

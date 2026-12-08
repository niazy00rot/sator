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
) {
	updateProfile := middleware.RequirePermission(authz, service.PermProfileUpdate)
	authRouters := router.Group("/auth")
	{
		authRouters.POST("/register", authController.Register)
		authRouters.POST("/login", authController.Login)
		authRouters.POST("/refresh", authController.Refresh)
		authRouters.POST("/logout", authController.Logout)
		authRouters.GET("/me", middleware.Authenticate(), authController.GetMe)
		authRouters.PATCH("/me", middleware.Authenticate(), updateProfile, authController.UpdateMe)
	}
}

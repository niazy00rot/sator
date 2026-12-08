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
	authenticate := middleware.Authenticate(loadUser)
	// Public auth endpoints are origin-checked (CSRF protection for the
	// cookie-auth flows). The CSRF check skips safe methods, so GET /me is
	// unaffected. NOTE: rate limiting was deliberately dropped per Nizo
	// (2026-12-08) — there is intentionally no rate limiter here.
	origin := middleware.RequireAllowedOrigin()
	authRouters := router.Group("/auth")
	{
		authRouters.POST("/register", origin, authController.Register)
		authRouters.POST("/login", origin, authController.Login)
		authRouters.POST("/refresh", origin, authController.Refresh)
		authRouters.POST("/logout", origin, authController.Logout)
		authRouters.POST("/forgot-password", origin, authController.ForgotPassword)
		authRouters.POST("/reset-password", origin, authController.ResetPassword)
		authRouters.POST("/change-password", authenticate, origin, authController.ChangePassword)
		authRouters.GET("/me", authenticate, authController.GetMe)
		authRouters.PATCH("/me", authenticate, origin, updateProfile, authController.UpdateMe)
	}
}

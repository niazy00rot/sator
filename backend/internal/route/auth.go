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
	// The :role segment decides which cookie pair authenticates these
	// endpoints: only that role's session counts.
	authenticateRole := middleware.AuthenticateForRoleParam(loadUser)
	// Public auth endpoints are origin-checked (CSRF protection for the
	// cookie-auth flows). The CSRF check skips safe methods, so GET /me is
	// unaffected. NOTE: rate limiting was deliberately dropped per Nizo
	// (2026-12-08) — there is intentionally no rate limiter here.
	origin := middleware.RequireAllowedOrigin()
	authRouters := router.Group("/auth")
	{
		authRouters.POST("/register", origin, authController.Register)
		authRouters.POST("/forgot-password", origin, authController.ForgotPassword)
		authRouters.POST("/reset-password", origin, authController.ResetPassword)

		// Role-scoped auth: one login/session per role, carried in that
		// role's own cookie pair, so each app keeps its own session in
		// the same browser. The generic /login, /refresh, /logout, /me
		// and /change-password endpoints are gone; every frontend calls
		// its own role's endpoints.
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

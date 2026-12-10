package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

func RegisterRestaurantRoutes(api *gin.RouterGroup, h *controller.RestaurantController, authz middleware.PermissionChecker, loadUser middleware.UserStatusLoader) {
	canCreate := middleware.RequirePermission(authz, service.PermRestaurantCreate)

	pub := api.Group("", middleware.OptionalAuthenticate())
	{
		pub.GET("/restaurants", h.List)
		pub.GET("/restaurants/:id", h.Get)
		pub.GET("/restaurant-categories", h.ListCategories)
	}

	priv := api.Group("", middleware.Authenticate(loadUser, middleware.RoleRestaurant, middleware.RoleAdmin))
	{
		priv.GET("/restaurants/mine", h.ListMine)
		priv.PUT("/restaurants/:id", h.Update)
		priv.DELETE("/restaurants/:id", h.Delete)

		priv.POST("/restaurants/:id/logo", h.UploadLogo)
		priv.DELETE("/restaurants/:id/logo", h.DeleteLogo)
		priv.POST("/restaurants/:id/cover", h.UploadCover)
		priv.DELETE("/restaurants/:id/cover", h.DeleteCover)
	}

	admin := api.Group("", middleware.Authenticate(loadUser, middleware.RoleAdmin))
	{
		admin.POST("/restaurants", canCreate, h.CreateForAdmin)
	}
}

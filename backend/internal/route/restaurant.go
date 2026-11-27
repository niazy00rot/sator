package route

import (
	"github.com/gin-gonic/gin"
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
)

func RegisterRestaurantRouter(
	router *gin.RouterGroup,
	restaurantController *controller.RestaurantController,
	authz middleware.PermissionChecker,
) {
	restaurants := router.Group("/restaurants")
	{
		// Public
		restaurants.GET("", restaurantController.List)
		restaurants.GET("/:id", restaurantController.Get)

		// Authenticated owner/admin
		restaurants.GET("/me",
			middleware.Authenticate(),
			middleware.RequirePermission(authz, "restaurants.read"),
			restaurantController.ListMine,
		)
		restaurants.POST("",
			middleware.Authenticate(),
			middleware.RequirePermission(authz, "restaurants.create"),
			restaurantController.Create,
		)
		restaurants.PUT("/:id",
			middleware.Authenticate(),
			middleware.RequirePermission(authz, "restaurants.update"),
			restaurantController.Update,
		)
		restaurants.DELETE("/:id",
			middleware.Authenticate(),
			middleware.RequirePermission(authz, "restaurants.delete"),
			restaurantController.Delete,
		)
	}
}

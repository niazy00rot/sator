package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"

	"github.com/gin-gonic/gin"
)

// RegisterMenuRoutes wires menu-category and product endpoints.
// Writes only need a valid login; ownership (or the manage_any permission) is checked in the service.
func RegisterMenuRoutes(api *gin.RouterGroup, h *controller.MenuController) {
	pub := api.Group("", middleware.OptionalAuthenticate())
	{
		pub.GET("/restaurants/:id/menu", h.GetMenu)
		pub.GET("/restaurants/:id/menu-categories", h.ListCategories)
		pub.GET("/restaurants/:id/products", h.ListProducts)
		pub.GET("/products/:id", h.GetProduct)
	}

	priv := api.Group("", middleware.Authenticate())
	{
		priv.POST("/restaurants/:id/menu-categories", h.CreateCategory)
		priv.PUT("/menu-categories/:id", h.UpdateCategory)
		priv.DELETE("/menu-categories/:id", h.DeleteCategory)

		priv.POST("/restaurants/:id/products", h.CreateProduct)
		priv.PUT("/products/:id", h.UpdateProduct)
		priv.PATCH("/products/:id/availability", h.SetAvailability)
		priv.DELETE("/products/:id", h.DeleteProduct)
	}
}
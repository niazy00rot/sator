package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

func RegisterMenuRoutes(api *gin.RouterGroup, h *controller.MenuController, authz middleware.PermissionChecker, loadUser middleware.UserStatusLoader) {
	createCategory := middleware.RequirePermission(authz, service.PermMenuCategoryCreate)
	updateCategory := middleware.RequirePermission(authz, service.PermMenuCategoryUpdate)
	deleteCategory := middleware.RequirePermission(authz, service.PermMenuCategoryDelete)
	createProduct := middleware.RequirePermission(authz, service.PermProductCreate)
	updateProduct := middleware.RequirePermission(authz, service.PermProductUpdate)
	deleteProduct := middleware.RequirePermission(authz, service.PermProductDelete)
	updateAvailability := middleware.RequirePermission(authz, service.PermProductUpdateAvailability)

	pub := api.Group("", middleware.OptionalAuthenticate())
	{
		pub.GET("/restaurants/:id/menu", h.GetMenu)
		pub.GET("/restaurants/:id/menu-categories", h.ListCategories)
		pub.GET("/restaurants/:id/products", h.ListProducts)
		pub.GET("/products/:id", h.GetProduct)
	}

	// Menu/product writes are permission-checked here as a second layer;
	// the service still enforces restaurant ownership on top of this.
	// Admins hold every permission, so they are included as well.
	priv := api.Group("", middleware.Authenticate(loadUser, middleware.RoleRestaurant, middleware.RoleAdmin))
	{
		priv.POST("/restaurants/:id/menu-categories", createCategory, h.CreateCategory)
		priv.PUT("/menu-categories/:id", updateCategory, h.UpdateCategory)
		priv.DELETE("/menu-categories/:id", deleteCategory, h.DeleteCategory)

		priv.POST("/restaurants/:id/products", createProduct, h.CreateProduct)
		priv.PUT("/products/:id", updateProduct, h.UpdateProduct)
		priv.PATCH("/products/:id/availability", updateAvailability, h.SetAvailability)
		priv.DELETE("/products/:id", deleteProduct, h.DeleteProduct)

		priv.POST("/products/:id/image", updateProduct, h.UploadProductImage)
		priv.DELETE("/products/:id/image", updateProduct, h.DeleteProductImage)
	}
}

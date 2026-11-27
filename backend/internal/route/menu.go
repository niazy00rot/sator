package route

import (
	"github.com/gin-gonic/gin"
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
)

func RegisterMenuRouter(
	router *gin.RouterGroup,
	menuController *controller.MenuController,
	authz middleware.PermissionChecker,
) {
	authenticate := middleware.Authenticate()
	canRead := middleware.RequirePermission(authz, "restaurants.read")
	canUpdate := middleware.RequirePermission(authz, "restaurants.update")

	// Public menu of an approved restaurant
	restaurants := router.Group("/restaurants")
	{
		restaurants.GET("/:id/categories", menuController.ListCategories)
		restaurants.GET("/:id/products", menuController.ListProducts)

		restaurants.POST("/:id/categories", authenticate, canUpdate, menuController.CreateCategory)
		restaurants.POST("/:id/products", authenticate, canUpdate, menuController.CreateProduct)
	}

	// Owner/admin view: includes inactive categories and unavailable products,
	// and works for restaurants that are still pending approval.
	manage := router.Group("/manage/restaurants", authenticate, canRead)
	{
		manage.GET("/:id/categories", menuController.ManageListCategories)
		manage.GET("/:id/products", menuController.ManageListProducts)
	}

	categories := router.Group("/categories")
	{
		categories.PUT("/:categoryId", authenticate, canUpdate, menuController.UpdateCategory)
		categories.DELETE("/:categoryId", authenticate, canUpdate, menuController.DeleteCategory)
	}

	products := router.Group("/products")
	{
		products.GET("/:productId", menuController.GetProduct)
		products.PUT("/:productId", authenticate, canUpdate, menuController.UpdateProduct)
		products.DELETE("/:productId", authenticate, canUpdate, menuController.DeleteProduct)
	}
}
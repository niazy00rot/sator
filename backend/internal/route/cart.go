package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

func RegisterCartRoutes(api *gin.RouterGroup, h *controller.CartController, authz middleware.PermissionChecker, loadUser middleware.UserStatusLoader) {
	readCart := middleware.RequirePermission(authz, service.PermCartReadOwn)
	updateCart := middleware.RequirePermission(authz, service.PermCartUpdateOwn)
	checkout := middleware.RequirePermission(authz, service.PermOrderCreate)

	priv := api.Group("", middleware.Authenticate(loadUser, middleware.RoleCustomer))
	{
		priv.GET("/cart", readCart, h.GetCart)
		priv.POST("/cart/items", updateCart, h.AddItem)
		priv.PATCH("/cart/items/:id", updateCart, h.UpdateItem)
		priv.DELETE("/cart/items/:id", updateCart, h.RemoveItem)
		priv.DELETE("/cart", updateCart, h.ClearCart)
		priv.POST("/cart/checkout", checkout, h.Checkout)
	}
}

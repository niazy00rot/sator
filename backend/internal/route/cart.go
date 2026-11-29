package route

import (
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

// RegisterCartRoutes wires the cart endpoints. All are behind Authenticate();
// cart permissions are checked by RequirePermission, ownership by the service.
func RegisterCartRoutes(api *gin.RouterGroup, h *controller.CartController, authz middleware.PermissionChecker) {
	readCart := middleware.RequirePermission(authz, service.PermCartReadOwn)
	updateCart := middleware.RequirePermission(authz, service.PermCartUpdateOwn)
	checkout := middleware.RequirePermission(authz, service.PermOrderCreate)

	priv := api.Group("", middleware.Authenticate())
	{
		priv.GET("/cart", readCart, h.GetCart)
		priv.POST("/cart/items", updateCart, h.AddItem)
		priv.PATCH("/cart/items/:id", updateCart, h.UpdateItem)
		priv.DELETE("/cart/items/:id", updateCart, h.RemoveItem)
		priv.DELETE("/cart", updateCart, h.ClearCart)
		priv.POST("/cart/checkout", checkout, h.Checkout)
	}
}

package middleware

import(
	"github.com/gin-gonic/gin"
)
// authintication middleware
func AuthMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Implement your authentication logic here
		// For example, check for a valid token in the request header
		token := c.GetHeader("Authorization")
}
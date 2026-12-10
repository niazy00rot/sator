package middleware

import (
	"os"

	"github.com/gin-gonic/gin"
)

func OptionalAuthenticate() gin.HandlerFunc {
	return func(c *gin.Context) {
		secret := os.Getenv("JWT_SECRET")
		if secret == "" {
			c.Next()
			return
		}
		if userID, role, ok := resolveAccessToken(c, secret, AllRoleAuths()); ok {
			c.Set("user_id", userID)
			c.Set("auth_role", role.DBRole)
			c.Set("auth_role_slug", string(role.Slug))
		}
		c.Next()
	}
}

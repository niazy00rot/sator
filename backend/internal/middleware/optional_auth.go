package middleware

import (
	"os"

	"github.com/gin-gonic/gin"
)

// OptionalAuthenticate sets user_id from a valid access-token cookie when
// one is present, and silently continues as anonymous otherwise. Used by
// public reads. It performs the same signature/expiry validation as
// Authenticate (including requiring exp) but never loads the user: the
// service layer re-checks ownership/permissions for anything sensitive.
func OptionalAuthenticate() gin.HandlerFunc {
	return func(c *gin.Context) {
		secret := os.Getenv("JWT_SECRET")
		tokenString := tokenFromRequest(c)
		if secret == "" || tokenString == "" {
			c.Next()
			return
		}
		claims, err := parseAccessToken(tokenString, secret)
		if err != nil {
			c.Next()
			return
		}
		if userID, ok := claims["user_id"].(string); ok && userID != "" {
			c.Set("user_id", userID)
		}
		c.Next()
	}
}

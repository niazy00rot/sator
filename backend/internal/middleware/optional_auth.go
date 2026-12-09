package middleware

import (
	"os"

	"github.com/gin-gonic/gin"
)

// OptionalAuthenticate sets user_id from a valid access-token cookie when
// one is present, and silently continues as anonymous otherwise. Used by
// public reads. It performs the same signature/expiry/role validation as
// Authenticate but never loads the user and never rejects the request: the
// service layer re-checks ownership/permissions for anything sensitive.
// With one cookie pair per login role, any role's cookie may identify the
// caller; the first valid one wins, and an Origin that identifies one app
// only counts that app's session (see resolveAccessToken).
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

package middleware

import (
	"context"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// RoleSlug identifies one of the four login roles. The slug is what appears
// in role-scoped auth URLs (/api/auth/{role}/login); each slug maps to one
// DB role name and one HttpOnly cookie pair, so each app keeps its own
// session in the same browser instead of all of them sharing one.
type RoleSlug string

const (
	RoleCustomer   RoleSlug = "customer"
	RoleRestaurant RoleSlug = "restaurant"
	RoleAdmin      RoleSlug = "admin"
	RoleDriver     RoleSlug = "driver"
)

// RoleAuth is the per-role auth configuration: the DB role name stored in
// the JWT "role" claim, plus the cookie pair that carries the role's
// session. Cookie attributes (HttpOnly, Secure, SameSite=None, Path=/,
// 15 min access, 7 day refresh) are the same for every role; only the
// names differ.
type RoleAuth struct {
	Slug          RoleSlug
	DBRole        string
	AccessCookie  string
	RefreshCookie string
}

// roleAuths is the canonical role order, used whenever several roles are
// tried in turn.
var roleAuths = []RoleAuth{
	{Slug: RoleCustomer, DBRole: "customer", AccessCookie: "customer_access_token", RefreshCookie: "customer_refresh_token"},
	{Slug: RoleRestaurant, DBRole: "restaurant_owner", AccessCookie: "restaurant_access_token", RefreshCookie: "restaurant_refresh_token"},
	{Slug: RoleAdmin, DBRole: "admin", AccessCookie: "admin_access_token", RefreshCookie: "admin_refresh_token"},
	{Slug: RoleDriver, DBRole: "delivery_man", AccessCookie: "driver_access_token", RefreshCookie: "driver_refresh_token"},
}

// AllRoleAuths returns the per-role auth configuration for every login role.
func AllRoleAuths() []RoleAuth {
	out := make([]RoleAuth, len(roleAuths))
	copy(out, roleAuths)
	return out
}

// AllRoleSlugs returns every login role slug in canonical order.
func AllRoleSlugs() []RoleSlug {
	out := make([]RoleSlug, len(roleAuths))
	for i, role := range roleAuths {
		out[i] = role.Slug
	}
	return out
}

// RoleAuthForSlug resolves a URL role slug (e.g. "driver") to its auth
// configuration. The second return value is false for unknown slugs.
func RoleAuthForSlug(slug string) (RoleAuth, bool) {
	for _, role := range roleAuths {
		if string(role.Slug) == slug {
			return role, true
		}
	}
	return RoleAuth{}, false
}

// originRoleHints maps a browser Origin to the app — and therefore the
// login role — that made the request. Only origins that identify exactly
// one app are listed, and they are hardcoded like the CORS origins: if an
// app's production URL ever changes, this map must be updated too.
// http://localhost:3000 serves whichever Next.js app is running there,
// and Expo web on :8081/:19006 is shared by the customer and delivery
// apps, so those fall back to trying the allowed roles in order.
var originRoleHints = map[string]RoleSlug{
	"https://satorgo.vercel.app":          RoleCustomer,
	"https://sator-restaurant.vercel.app": RoleRestaurant,
	"https://sator-admin.vercel.app":      RoleAdmin,
}

// UserStatusLoader reports whether the user with the given id exists and is
// active. It is implemented by the caller (a thin wrapper around the user
// repository) so this package stays decoupled from the storage layer.
type UserStatusLoader func(ctx context.Context, id uuid.UUID) (active bool, exists bool, err error)

// parseRoleToken validates an access token and requires its "role" claim to
// be the role the cookie belongs to: a token issued for one role must never
// authenticate when presented in another role's cookie.
func parseRoleToken(tokenString, secret, expectedRole string) (jwt.MapClaims, error) {
	claims, err := parseAccessToken(tokenString, secret)
	if err != nil {
		return nil, err
	}
	role, _ := claims["role"].(string)
	if role != expectedRole {
		return nil, jwt.ErrTokenInvalidClaims
	}
	return claims, nil
}

// tryRoleToken validates one role's access-token cookie. It reports the
// user id from the token when the cookie is present and the token is valid
// for that role; anything else is simply "no session for this role".
func tryRoleToken(c *gin.Context, secret string, role RoleAuth) (string, bool) {
	tokenString, err := c.Cookie(role.AccessCookie)
	if err != nil || tokenString == "" {
		return "", false
	}
	claims, err := parseRoleToken(tokenString, secret, role.DBRole)
	if err != nil {
		return "", false
	}
	userID, ok := claims["user_id"].(string)
	if !ok || userID == "" {
		return "", false
	}
	return userID, true
}

// resolveAccessToken finds the caller's session among the allowed roles and
// returns the user id plus the role that authenticated. When the Origin
// identifies one app, only that app's session counts: falling back to
// another role's cookie would resurrect exactly the cross-app leak this
// split exists to kill (e.g. the restaurant app showing the customer
// session). Otherwise the allowed roles are tried in order and the first
// valid token wins; an expired or invalid token is skipped, never fatal,
// so one role's stale session can never block another role's valid one.
func resolveAccessToken(c *gin.Context, secret string, roles []RoleAuth) (string, RoleAuth, bool) {
	if len(roles) == 0 {
		return "", RoleAuth{}, false
	}
	if slug, ok := originRoleHints[c.GetHeader("Origin")]; ok {
		for _, role := range roles {
			if role.Slug == slug {
				userID, ok := tryRoleToken(c, secret, role)
				if !ok {
					return "", RoleAuth{}, false
				}
				return userID, role, true
			}
		}
		// The identified app's role is not allowed on this endpoint.
		return "", RoleAuth{}, false
	}
	for _, role := range roles {
		if userID, ok := tryRoleToken(c, secret, role); ok {
			return userID, role, true
		}
	}
	return "", RoleAuth{}, false
}

// authenticateUser finishes authentication for a resolved session: it
// loads the user from the database on every request, so a token whose user
// no longer exists or has been deactivated is rejected and disabling an
// account takes effect immediately instead of only when the (short-lived)
// access token expires. On success it records the user id and the role
// that authenticated in the context.
func authenticateUser(c *gin.Context, loadUser UserStatusLoader, userID string, role RoleAuth) bool {
	id, err := uuid.Parse(userID)
	if err != nil {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
			"error": "Invalid user information",
		})
		return false
	}
	active, exists, err := loadUser(c.Request.Context(), id)
	if err != nil {
		c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to check user status",
		})
		return false
	}
	if !exists || !active {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
			"error": "Invalid or expired token",
		})
		return false
	}
	c.Set("user_id", userID)
	c.Set("auth_role", role.DBRole)
	c.Set("auth_role_slug", string(role.Slug))
	return true
}

func parseAccessToken(tokenString, secret string) (jwt.MapClaims, error) {
	token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, jwt.ErrSignatureInvalid
		}
		return []byte(secret), nil
	}, jwt.WithExpirationRequired())
	if err != nil {
		return nil, err
	}
	if token == nil || !token.Valid {
		return nil, jwt.ErrTokenInvalidClaims
	}
	claims, ok := token.Claims.(jwt.MapClaims)
	if !ok {
		return nil, jwt.ErrTokenInvalidClaims
	}
	return claims, nil
}

// Authenticate validates the access-token cookie of one of the given roles
// (cookie name + required role). Route groups pass the roles that may call
// them: customer routes pass RoleCustomer, restaurant routes
// RoleRestaurant, admin routes RoleAdmin, delivery routes RoleDriver, and
// endpoints shared by several roles pass all of them. There is no Bearer
// fallback: cookies only.
func Authenticate(loadUser UserStatusLoader, roles ...RoleSlug) gin.HandlerFunc {
	var roleAuths []RoleAuth
	if len(roles) == 0 {
		roleAuths = AllRoleAuths()
	} else {
		for _, slug := range roles {
			if role, ok := RoleAuthForSlug(string(slug)); ok {
				roleAuths = append(roleAuths, role)
			}
		}
	}
	return func(c *gin.Context) {
		secret := os.Getenv("JWT_SECRET")
		if secret == "" {
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "Authentication is not configured",
			})
			return
		}

		userID, role, ok := resolveAccessToken(c, secret, roleAuths)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Authentication required",
			})
			return
		}
		if !authenticateUser(c, loadUser, userID, role) {
			return
		}
		c.Next()
	}
}

// AuthenticateForRoleParam authenticates role-scoped auth endpoints
// (/api/auth/:role/me, /api/auth/:role/change-password): the role comes
// from the URL, and only that role's cookie counts. Unknown role slugs
// are 404.
func AuthenticateForRoleParam(loadUser UserStatusLoader) gin.HandlerFunc {
	return func(c *gin.Context) {
		secret := os.Getenv("JWT_SECRET")
		if secret == "" {
			c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
				"error": "Authentication is not configured",
			})
			return
		}

		role, ok := RoleAuthForSlug(c.Param("role"))
		if !ok {
			c.AbortWithStatusJSON(http.StatusNotFound, gin.H{
				"error": "Unknown role",
			})
			return
		}
		userID, ok := tryRoleToken(c, secret, role)
		if !ok {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Authentication required",
			})
			return
		}
		if !authenticateUser(c, loadUser, userID, role) {
			return
		}
		c.Next()
	}
}

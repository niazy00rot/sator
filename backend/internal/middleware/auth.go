package middleware

import (
	"context"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

type RoleSlug string

const (
	RoleCustomer   RoleSlug = "customer"
	RoleRestaurant RoleSlug = "restaurant"
	RoleAdmin      RoleSlug = "admin"
	RoleDriver     RoleSlug = "driver"
)

type RoleAuth struct {
	Slug          RoleSlug
	DBRole        string
	AccessCookie  string
	RefreshCookie string
}

var roleAuths = []RoleAuth{
	{Slug: RoleCustomer, DBRole: "customer", AccessCookie: "customer_access_token", RefreshCookie: "customer_refresh_token"},
	{Slug: RoleRestaurant, DBRole: "restaurant_owner", AccessCookie: "restaurant_access_token", RefreshCookie: "restaurant_refresh_token"},
	{Slug: RoleAdmin, DBRole: "admin", AccessCookie: "admin_access_token", RefreshCookie: "admin_refresh_token"},
	{Slug: RoleDriver, DBRole: "delivery_man", AccessCookie: "driver_access_token", RefreshCookie: "driver_refresh_token"},
}

func AllRoleAuths() []RoleAuth {
	out := make([]RoleAuth, len(roleAuths))
	copy(out, roleAuths)
	return out
}

func AllRoleSlugs() []RoleSlug {
	out := make([]RoleSlug, len(roleAuths))
	for i, role := range roleAuths {
		out[i] = role.Slug
	}
	return out
}

func RoleAuthForSlug(slug string) (RoleAuth, bool) {
	for _, role := range roleAuths {
		if string(role.Slug) == slug {
			return role, true
		}
	}
	return RoleAuth{}, false
}

var originRoleHints = map[string]RoleSlug{
	"https://satorgo.vercel.app":          RoleCustomer,
	"https://sator-restaurant.vercel.app": RoleRestaurant,
	"https://sator-admin.vercel.app":      RoleAdmin,
}

type UserStatusLoader func(ctx context.Context, id uuid.UUID) (active bool, exists bool, err error)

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
		return "", RoleAuth{}, false
	}
	for _, role := range roles {
		if userID, ok := tryRoleToken(c, secret, role); ok {
			return userID, role, true
		}
	}
	return "", RoleAuth{}, false
}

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

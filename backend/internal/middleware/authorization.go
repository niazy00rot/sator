package middleware

import (
	"context"
	"net/http"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type PermissionChecker interface {
	HasPermission(
		ctx context.Context,
		userID uuid.UUID,
		permissionName string,
	) (bool, error)
}

func RequirePermission(
	authzService PermissionChecker,
	permissionName string,
) gin.HandlerFunc {
	return RequireAnyPermission(authzService, permissionName)
}

func RequireAnyPermission(
	authzService PermissionChecker,
	permissionNames ...string,
) gin.HandlerFunc {
	return func(c *gin.Context) {
		userID, exists := c.Get("user_id")
		if !exists {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Authentication required",
			})
			return
		}
		idString, ok := userID.(string)
		if !ok || idString == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Invalid user ID",
			})
			return
		}
		id, err := uuid.Parse(idString)
		if err != nil {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{
				"error": "Invalid user ID",
			})
			return
		}
		for _, permissionName := range permissionNames {
			allowed, err := authzService.HasPermission(
				c.Request.Context(),
				id,
				permissionName,
			)
			if err != nil {
				c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{
					"error": "Failed to check permissions",
				})
				return
			}
			if allowed {
				c.Next()
				return
			}
		}
		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
			"error": "You don't have permission to perform this action",
		})
	}
}

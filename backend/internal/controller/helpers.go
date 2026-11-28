package controller

import (
	"context"
	"errors"
	"log"
	"net/http"

	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// PermissionChecker matches middleware.PermissionChecker, so your authorization service fits both.
type PermissionChecker interface {
	HasPermission(ctx context.Context, userID uuid.UUID, permissionName string) (bool, error)
}

// actorResolver builds the caller from the "user_id" set by Authenticate / OptionalAuthenticate.
// IsAdmin = holds the admin.restaurant.update permission.
type actorResolver struct{ authz PermissionChecker }

func (r actorResolver) resolve(c *gin.Context) (*service.Actor, error) {
	raw, ok := c.Get("user_id")
	if !ok {
		return nil, nil
	}
	s, ok := raw.(string)
	if !ok {
		return nil, nil
	}
	id, err := uuid.Parse(s)
	if err != nil {
		return nil, nil
	}
	isAdmin, err := r.authz.HasPermission(c.Request.Context(), id, service.PermRestaurantManageAny)
	if err != nil {
		return nil, err
	}
	return &service.Actor{UserID: id, IsAdmin: isAdmin}, nil
}

// optional: nil actor = anonymous. ok=false means an error response was already written.
func (r actorResolver) optional(c *gin.Context) (*service.Actor, bool) {
	a, err := r.resolve(c)
	if err != nil {
		log.Printf("permission check failed: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to check permissions"})
		return nil, false
	}
	return a, true
}

// required: for routes behind Authenticate().
func (r actorResolver) required(c *gin.Context) (service.Actor, bool) {
	a, ok := r.optional(c)
	if !ok {
		return service.Actor{}, false
	}
	if a == nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Authentication required"})
		return service.Actor{}, false
	}
	return *a, true
}

func uuidParam(c *gin.Context, name string) (uuid.UUID, bool) {
	id, err := uuid.Parse(c.Param(name))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid " + name})
		return uuid.Nil, false
	}
	return id, true
}

func bindError(c *gin.Context, err error) {
	c.JSON(http.StatusBadRequest, gin.H{"error": "validation failed", "details": err.Error()})
}

func respondError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, service.ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	case errors.Is(err, service.ErrForbidden):
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
	case errors.Is(err, service.ErrInvalidInput):
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
	case errors.Is(err, service.ErrConflict):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	default:
		log.Printf("internal error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal server error"})
	}
}

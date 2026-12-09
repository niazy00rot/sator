package controller

import (
	"errors"
	"log"
	"net/http"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/service"

	"github.com/gin-gonic/gin"
)

type AdminController struct {
	actorResolver
	svc *service.AdminService
}

func NewAdminController(svc *service.AdminService, authz PermissionChecker) *AdminController {
	return &AdminController{actorResolver: actorResolver{authz: authz}, svc: svc}
}

func (h *AdminController) ListUsers(c *gin.Context) {
	if _, ok := h.required(c); !ok {
		return
	}
	var q dto.AdminUserListQuery
	if err := c.ShouldBindQuery(&q); err != nil {
		bindError(c, err)
		return
	}
	q.Normalize()
	items, total, err := h.svc.ListUsers(c.Request.Context(), q)
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, dto.PageResponse[dto.AdminUserResponse]{
		Items: items, Page: q.Page, PageSize: q.Limit, Total: total,
	})
}

func (h *AdminController) CreateUser(c *gin.Context) {
	if _, ok := h.required(c); !ok {
		return
	}
	var req dto.CreateAdminUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	user, err := h.svc.CreateUser(c.Request.Context(), req)
	if err != nil {
		// Generic on purpose, same as registration: the response must
		// not reveal whether the email is already registered.
		if errors.Is(err, service.ErrEmailAlreadyExists) {
			c.JSON(http.StatusConflict, gin.H{"error": "This email cannot be used"})
			return
		}
		if errors.Is(err, service.ErrInvalidPassword) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Password must be between 8 and 72 characters"})
			return
		}
		respondError(c, err)
		return
	}
	c.JSON(http.StatusCreated, user)
}

func (h *AdminController) UpdateUser(c *gin.Context) {
	actor, ok := h.required(c)
	if !ok {
		return
	}
	id, ok := uuidParam(c, "id")
	if !ok {
		return
	}
	var req dto.UpdateAdminUserRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		bindError(c, err)
		return
	}
	// Changing is_active (activating or deactivating) needs the
	// deactivate permission on top of the update permission the route
	// already checked: an admin who may edit names must not be able to
	// disable accounts without the matching permission.
	if req.IsActive != nil {
		allowed, err := h.authz.HasPermission(c.Request.Context(), actor.UserID, service.PermAdminUserDeactivate)
		if err != nil {
			log.Printf("admin controller: permission check failed: %v", err)
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to check permissions"})
			return
		}
		if !allowed {
			c.JSON(http.StatusForbidden, gin.H{"error": "You don't have permission to perform this action"})
			return
		}
	}
	user, err := h.svc.UpdateUser(c.Request.Context(), actor.UserID, id, req)
	if err != nil {
		if errors.Is(err, service.ErrEmailAlreadyExists) {
			c.JSON(http.StatusConflict, gin.H{"error": "This email cannot be used"})
			return
		}
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, user)
}

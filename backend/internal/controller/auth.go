package controller

import (
	"errors"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"sator.local/backend/internal/service"
)

const (
	accessCookieName   = "access_token"
	refreshCookieName  = "refresh_token"
	accessCookieMaxAge = 24 * 60 * 60
	refreshCookieMaxAge = 7 * 24 * 60 * 60
)

type AuthController struct {
	authService *service.AuthService
}

func NewAuthController(authService *service.AuthService) *AuthController {
	return &AuthController{
		authService: authService,
	}
}

func setAuthCookies(ctx *gin.Context, accessToken, refreshToken string) {
	ctx.SetSameSite(http.SameSiteNoneMode)
	ctx.SetCookie(accessCookieName, accessToken, accessCookieMaxAge, "/", "", true, true)
	ctx.SetCookie(refreshCookieName, refreshToken, refreshCookieMaxAge, "/", "", true, true)
}

func clearAuthCookies(ctx *gin.Context) {
	ctx.SetSameSite(http.SameSiteNoneMode)
	ctx.SetCookie(accessCookieName, "", -1, "/", "", true, true)
	ctx.SetCookie(refreshCookieName, "", -1, "/", "", true, true)
}

type RegisterRequest struct {
	Name     string `json:"name" binding:"required"`
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required,min=8"`
	Phone    string `json:"phone"`
}

func (c *AuthController) Register(ctx *gin.Context) {
	var req RegisterRequest

	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid registration data",
			"details": err.Error(),
		})
		return
	}

	response, err := c.authService.Register(ctx.Request.Context(), service.RegisterRequest{
		Name:     req.Name,
		Email:    req.Email,
		Password: req.Password,
		Phone:    req.Phone,
	})
	if err != nil {
		if errors.Is(err, service.ErrEmailAlreadyExists) {
			ctx.JSON(http.StatusConflict, gin.H{"error": "Email already exists"})
			return
		}
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			ctx.JSON(http.StatusConflict, gin.H{"error": "Email or phone already exists"})
			return
		}
		log.Printf("auth controller: register failed: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to register user"})
		return
	}

	setAuthCookies(ctx, response.AccessToken, response.RefreshToken)

	ctx.JSON(http.StatusCreated, gin.H{
		"message": "User registered successfully",
		"user": gin.H{
			"id":    response.User.ID,
			"name":  response.User.Name,
			"email": response.User.Email,
			"phone": response.User.Phone,
			"role":  response.Role,
		},
	})
}

type LoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
}

func (c *AuthController) Login(ctx *gin.Context) {
	var req LoginRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid login data",
			"details": err.Error(),
		})
		return
	}

	response, err := c.authService.Login(ctx.Request.Context(), service.LoginRequest{
		Email:    req.Email,
		Password: req.Password,
	})
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidCredentials):
			ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid email or password"})
		case errors.Is(err, service.ErrAccountDisabled):
			ctx.JSON(http.StatusForbidden, gin.H{"error": "Your account is disabled"})
		default:
			log.Printf("auth controller: login failed: %v", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to log in"})
		}
		return
	}

	setAuthCookies(ctx, response.AccessToken, response.RefreshToken)

	ctx.JSON(http.StatusOK, gin.H{
		"message": "Login successful",
		"user": gin.H{
			"id":    response.User.ID,
			"name":  response.User.Name,
			"email": response.User.Email,
			"phone": response.User.Phone,
			"role":  response.Role,
		},
	})
}

func (c *AuthController) Refresh(ctx *gin.Context) {
	refreshToken, err := ctx.Cookie(refreshCookieName)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Refresh token required"})
		return
	}

	response, err := c.authService.Refresh(ctx.Request.Context(), refreshToken)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidRefreshToken):
			clearAuthCookies(ctx)
			ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired refresh token"})
		case errors.Is(err, service.ErrAccountDisabled):
			clearAuthCookies(ctx)
			ctx.JSON(http.StatusForbidden, gin.H{"error": "Your account is disabled"})
		default:
			log.Printf("auth controller: refresh failed: %v", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to refresh session"})
		}
		return
	}

	setAuthCookies(ctx, response.AccessToken, response.RefreshToken)
	ctx.JSON(http.StatusOK, gin.H{"message": "Session refreshed successfully"})
}

func (c *AuthController) Logout(ctx *gin.Context) {
	refreshToken, _ := ctx.Cookie(refreshCookieName)

	err := c.authService.Logout(ctx.Request.Context(), refreshToken)

	clearAuthCookies(ctx)

	if err != nil {
		log.Printf("auth controller: logout failed: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to log out"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "Logged out successfully"})
}

func (c *AuthController) GetMe(ctx *gin.Context) {
	id, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}

	user, err := c.authService.GetMe(ctx.Request.Context(), id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			clearAuthCookies(ctx)
			ctx.JSON(http.StatusUnauthorized, gin.H{"error": "User not found"})
			return
		}
		log.Printf("auth controller: get me failed: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to retrieve user"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"message": "User retrieved successfully",
		"data":    user,
	})
}

func (c *AuthController) UpdateMe(ctx *gin.Context) {
	id, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}

	var req struct {
		Name string `json:"name" binding:"required"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid profile data"})
		return
	}

	user, err := c.authService.UpdateName(ctx.Request.Context(), id, req.Name)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidName):
			ctx.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		case errors.Is(err, gorm.ErrRecordNotFound):
			clearAuthCookies(ctx)
			ctx.JSON(http.StatusUnauthorized, gin.H{"error": "User not found"})
		default:
			log.Printf("auth controller: update profile failed: %v", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update profile"})
		}
		return
	}

	ctx.JSON(http.StatusOK, gin.H{
		"message": "Profile updated successfully",
		"data":    user,
	})
}

func authenticatedUserID(ctx *gin.Context) (uuid.UUID, bool) {
	userID, exists := ctx.Get("user_id")
	if !exists {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "User not authenticated"})
		return uuid.Nil, false
	}
	userIDString, ok := userID.(string)
	if !ok {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid user ID"})
		return uuid.Nil, false
	}
	id, err := uuid.Parse(userIDString)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid user ID"})
		return uuid.Nil, false
	}
	return id, true
}

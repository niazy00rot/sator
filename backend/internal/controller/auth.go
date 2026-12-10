package controller

import (
	"errors"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/repository"
	"sator.local/backend/internal/service"
)

const (
	// Kept in sync with the access-token TTL in service/auth.go (15 min).
	accessCookieMaxAge  = 15 * 60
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

// roleAuthFromParam resolves the :role URL segment to its cookie pair.
// Unknown slugs are 404: there is no such login role. The
// AuthenticateForRoleParam middleware already rejects unknown slugs, so
// handlers reached through it always resolve; this is a second check for
// the public role endpoints (login/refresh/logout).
func roleAuthFromParam(ctx *gin.Context) (middleware.RoleAuth, bool) {
	role, ok := middleware.RoleAuthForSlug(ctx.Param("role"))
	if !ok {
		ctx.JSON(http.StatusNotFound, gin.H{"error": "Unknown role"})
		return middleware.RoleAuth{}, false
	}
	return role, true
}

// mustRoleAuth resolves a role slug that is fixed in code. It cannot fail
// for the four known slugs.
func mustRoleAuth(slug middleware.RoleSlug) middleware.RoleAuth {
	role, _ := middleware.RoleAuthForSlug(string(slug))
	return role
}

func setRoleCookies(ctx *gin.Context, role middleware.RoleAuth, accessToken, refreshToken string) {
	ctx.SetSameSite(http.SameSiteNoneMode)
	ctx.SetCookie(role.AccessCookie, accessToken, accessCookieMaxAge, "/", "", true, true)
	ctx.SetCookie(role.RefreshCookie, refreshToken, refreshCookieMaxAge, "/", "", true, true)
}

func clearRoleCookies(ctx *gin.Context, role middleware.RoleAuth) {
	ctx.SetSameSite(http.SameSiteNoneMode)
	ctx.SetCookie(role.AccessCookie, "", -1, "/", "", true, true)
	ctx.SetCookie(role.RefreshCookie, "", -1, "/", "", true, true)
}

type RegisterRequest struct {
	Name     string `json:"name" binding:"required"`
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required,min=8,max=72"`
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
		// The email and phone cases answer separately on purpose: a
		// taken phone used to be misreported as an email problem, which
		// sent users changing emails forever while the phone was the
		// actual duplicate.
		if errors.Is(err, service.ErrEmailAlreadyExists) {
			ctx.JSON(http.StatusConflict, gin.H{"error": "This email cannot be used"})
			return
		}
		if errors.Is(err, service.ErrPhoneAlreadyExists) {
			ctx.JSON(http.StatusConflict, gin.H{"error": "This phone number is already registered"})
			return
		}
		if errors.Is(err, service.ErrInvalidPassword) {
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "Password must be between 8 and 72 characters"})
			return
		}
		if errors.Is(err, repository.ErrDuplicate) || errors.Is(err, gorm.ErrDuplicatedKey) {
			ctx.JSON(http.StatusConflict, gin.H{"error": "This email or phone number cannot be used"})
			return
		}
		log.Printf("auth controller: register failed: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to register user"})
		return
	}

	// Registration always creates a customer account, so it issues the
	// customer session.
	setRoleCookies(ctx, mustRoleAuth(middleware.RoleCustomer), response.AccessToken, response.RefreshToken)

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
	role, ok := roleAuthFromParam(ctx)
	if !ok {
		return
	}

	var req LoginRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid login data",
			"details": err.Error(),
		})
		return
	}

	// The role-scoped endpoint only logs in users of its own role; a
	// wrong-role account gets the same generic 401 as a wrong password.
	response, err := c.authService.Login(ctx.Request.Context(), service.LoginRequest{
		Email:    req.Email,
		Password: req.Password,
	}, role.DBRole)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidCredentials):
			ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid email or password"})
		default:
			log.Printf("auth controller: login failed: %v", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to log in"})
		}
		return
	}

	setRoleCookies(ctx, role, response.AccessToken, response.RefreshToken)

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
	role, ok := roleAuthFromParam(ctx)
	if !ok {
		return
	}

	refreshToken, err := ctx.Cookie(role.RefreshCookie)
	if err != nil {
		ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Refresh token required"})
		return
	}

	response, err := c.authService.Refresh(ctx.Request.Context(), refreshToken, role.DBRole)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidRefreshToken):
			clearRoleCookies(ctx, role)
			ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired refresh token"})
		case errors.Is(err, service.ErrInvalidCredentials):
			clearRoleCookies(ctx, role)
			ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired refresh token"})
		default:
			log.Printf("auth controller: refresh failed: %v", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to refresh session"})
		}
		return
	}

	setRoleCookies(ctx, role, response.AccessToken, response.RefreshToken)
	ctx.JSON(http.StatusOK, gin.H{"message": "Session refreshed successfully"})
}

func (c *AuthController) Logout(ctx *gin.Context) {
	role, ok := roleAuthFromParam(ctx)
	if !ok {
		return
	}

	// Only this role's session is cleared: the other roles' cookies are
	// untouched, so logging out of one app never logs the user out of the
	// others.
	refreshToken, _ := ctx.Cookie(role.RefreshCookie)

	err := c.authService.Logout(ctx.Request.Context(), refreshToken)

	clearRoleCookies(ctx, role)

	if err != nil {
		log.Printf("auth controller: logout failed: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to log out"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "Logged out successfully"})
}

func (c *AuthController) ChangePassword(ctx *gin.Context) {
	if _, ok := roleAuthFromParam(ctx); !ok {
		return
	}

	id, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}

	var req struct {
		CurrentPassword string `json:"current_password" binding:"required"`
		NewPassword     string `json:"new_password" binding:"required,min=8,max=72"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid password data"})
		return
	}

	err := c.authService.ChangePassword(ctx.Request.Context(), id, req.CurrentPassword, req.NewPassword)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidCredentials):
			ctx.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid email or password"})
		case errors.Is(err, service.ErrInvalidPassword):
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "Password must be between 8 and 72 characters"})
		default:
			log.Printf("auth controller: change password failed: %v", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to change password"})
		}
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "Password changed successfully"})
}

func (c *AuthController) ForgotPassword(ctx *gin.Context) {
	var req struct {
		Email string `json:"email" binding:"required,email"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid email"})
		return
	}

	// Always the same generic response: it must not reveal whether the
	// email belongs to an account. No email is sent (there is no email
	// service in this stack); see service.ForgotPassword.
	if err := c.authService.ForgotPassword(ctx.Request.Context(), req.Email); err != nil {
		log.Printf("auth controller: forgot password failed: %v", err)
		ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to process request"})
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "If an account exists for this email, a password reset was requested."})
}

func (c *AuthController) ResetPassword(ctx *gin.Context) {
	var req struct {
		Token       string `json:"token" binding:"required"`
		NewPassword string `json:"new_password" binding:"required,min=8,max=72"`
	}
	if err := ctx.ShouldBindJSON(&req); err != nil {
		ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid reset data"})
		return
	}

	err := c.authService.ResetPassword(ctx.Request.Context(), req.Token, req.NewPassword)
	if err != nil {
		switch {
		case errors.Is(err, service.ErrInvalidResetToken):
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "Invalid or expired reset token"})
		case errors.Is(err, service.ErrInvalidPassword):
			ctx.JSON(http.StatusBadRequest, gin.H{"error": "Password must be between 8 and 72 characters"})
		default:
			log.Printf("auth controller: reset password failed: %v", err)
			ctx.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to reset password"})
		}
		return
	}

	ctx.JSON(http.StatusOK, gin.H{"message": "Password reset successfully"})
}

func (c *AuthController) GetMe(ctx *gin.Context) {
	role, ok := roleAuthFromParam(ctx)
	if !ok {
		return
	}

	id, ok := authenticatedUserID(ctx)
	if !ok {
		return
	}

	user, err := c.authService.GetMe(ctx.Request.Context(), id)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			clearRoleCookies(ctx, role)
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
	role, ok := roleAuthFromParam(ctx)
	if !ok {
		return
	}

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
			clearRoleCookies(ctx, role)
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

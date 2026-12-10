package service

import (
	"context"
	"errors"
	"log"
	"os"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"
	"sator.local/backend/internal/utils"
)

const (
	accessTokenTTL  = 15 * time.Minute
	refreshTokenTTL = 7 * 24 * time.Hour

	resetTokenTTL = time.Hour
)

var (
	ErrEmailAlreadyExists  = errors.New("email already exists")
	ErrPhoneAlreadyExists  = errors.New("phone already exists")
	ErrInvalidCredentials  = errors.New("invalid email or password")
	ErrInvalidRefreshToken = errors.New("refresh token is invalid or expired")
	ErrInvalidResetToken   = errors.New("reset token is invalid or expired")
	ErrInvalidPassword     = errors.New("password must be between 8 and 72 characters")
	ErrInvalidName         = errors.New("name must contain between 3 and 150 characters")
)

func validatePassword(password string) error {
	if length := len([]byte(password)); length < 8 || length > 72 {
		return ErrInvalidPassword
	}
	return nil
}

var (
	dummyPasswordHash     []byte
	dummyPasswordHashOnce sync.Once
)

func dummyCompare(password string) {
	dummyPasswordHashOnce.Do(func() {
		hash, err := bcrypt.GenerateFromPassword([]byte("sator-dummy-password-for-timing"), bcrypt.DefaultCost)
		if err == nil {
			dummyPasswordHash = hash
		}
	})
	if dummyPasswordHash != nil {
		_ = bcrypt.CompareHashAndPassword(dummyPasswordHash, []byte(password))
	}
}

type UserRepo interface {
	Create(ctx context.Context, user *models.User) error
	FindByEmail(ctx context.Context, email string) (*models.User, error)
	FindByPhone(ctx context.Context, phone string) (*models.User, error)
	FindByID(ctx context.Context, id uuid.UUID) (*models.User, error)
	UpdateName(ctx context.Context, id uuid.UUID, name string) error
	UpdatePassword(ctx context.Context, id uuid.UUID, passwordHash string) error
}

type RefreshTokenRepo interface {
	AddRefreshToken(ctx context.Context, rt *models.RefreshToken) error
	FindByTokenHash(ctx context.Context, tokenHash string) (*models.RefreshToken, error)
	RevokeRefreshToken(ctx context.Context, id uuid.UUID) error
	RevokeAllForUser(ctx context.Context, userID uuid.UUID) error
	PurgeExpired(ctx context.Context, olderThan time.Duration) (int64, error)
}

type PasswordResetRepo interface {
	Create(ctx context.Context, pr *models.PasswordReset) error
	FindByTokenHash(ctx context.Context, tokenHash string) (*models.PasswordReset, error)
	MarkUsed(ctx context.Context, id uuid.UUID) error
	DeleteUnusedForUser(ctx context.Context, userID uuid.UUID) error
}

type RoleRepo interface {
	FindIDByName(ctx context.Context, name string) (uuid.UUID, error)
	FindByID(ctx context.Context, id uuid.UUID) (*models.Role, error)
}

type AuthService struct {
	userRepo          UserRepo
	refreshTokenRepo  RefreshTokenRepo
	passwordResetRepo PasswordResetRepo
	roleRepo          RoleRepo
}

func NewAuthService(userRepo UserRepo, refreshTokenRepo RefreshTokenRepo, passwordResetRepo PasswordResetRepo, roleRepo RoleRepo) *AuthService {
	return &AuthService{
		userRepo:          userRepo,
		refreshTokenRepo:  refreshTokenRepo,
		passwordResetRepo: passwordResetRepo,
		roleRepo:          roleRepo,
	}
}

type RegisterRequest struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
	Phone    string `json:"phone"`
}

type RegisterResponse struct {
	User         *models.User `json:"user"`
	Role         string       `json:"role"`
	AccessToken  string       `json:"access_token"`
	RefreshToken string       `json:"refresh_token"`
}

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type UserProfileResponse struct {
	ID    uuid.UUID `json:"id"`
	Name  string    `json:"name"`
	Email string    `json:"email"`
	Phone string    `json:"phone"`
	Role  string    `json:"role"`
}

func (s *AuthService) Register(
	ctx context.Context,
	input RegisterRequest,
) (*RegisterResponse, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))
	phone := strings.TrimSpace(input.Phone)

	if err := validatePassword(input.Password); err != nil {
		return nil, err
	}

	existingUser, err := s.userRepo.FindByEmail(ctx, email)
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if existingUser != nil {
		return nil, ErrEmailAlreadyExists
	}

	if phone != "" {
		existingPhone, err := s.userRepo.FindByPhone(ctx, phone)
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, err
		}
		if existingPhone != nil {
			return nil, ErrPhoneAlreadyExists
		}
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(input.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	roleID, err := s.roleRepo.FindIDByName(ctx, "customer")
	if err != nil {
		return nil, err
	}

	user := &models.User{
		Name:         strings.TrimSpace(input.Name),
		Email:        email,
		PasswordHash: string(hashedPassword),
		Phone:        phone,
		RoleID:       roleID,
	}
	if err := s.userRepo.Create(ctx, user); err != nil {
		if errors.Is(err, repository.ErrDuplicate) {
			if u, e := s.userRepo.FindByEmail(ctx, email); e == nil && u != nil {
				return nil, ErrEmailAlreadyExists
			}
			if phone != "" {
				if u, e := s.userRepo.FindByPhone(ctx, phone); e == nil && u != nil {
					return nil, ErrPhoneAlreadyExists
				}
			}
		}
		return nil, err
	}

	return s.issueSession(ctx, user, "customer")
}

func (s *AuthService) Login(
	ctx context.Context,
	input LoginRequest,
	expectedRole string,
) (*RegisterResponse, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))

	user, err := s.userRepo.FindByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			dummyCompare(input.Password)
			return nil, ErrInvalidCredentials
		}
		return nil, err
	}

	if err := bcrypt.CompareHashAndPassword(
		[]byte(user.PasswordHash),
		[]byte(input.Password),
	); err != nil {
		return nil, ErrInvalidCredentials
	}

	if !user.IsActive {
		return nil, ErrInvalidCredentials
	}

	role, err := s.roleRepo.FindByID(ctx, user.RoleID)
	if err != nil {
		return nil, err
	}

	if role.Name != expectedRole {
		return nil, ErrInvalidCredentials
	}

	return s.issueSession(ctx, user, role.Name)
}

func (s *AuthService) Refresh(ctx context.Context, refreshToken, expectedRole string) (*RegisterResponse, error) {
	stored, err := s.refreshTokenRepo.FindByTokenHash(ctx, utils.HashRefreshToken(refreshToken))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidRefreshToken
		}
		return nil, err
	}
	if stored.RevokedAt != nil || !stored.ExpiresAt.After(time.Now().UTC()) {
		if revokeErr := s.refreshTokenRepo.RevokeAllForUser(ctx, stored.UserID); revokeErr != nil {
			log.Printf("auth service: failed to revoke refresh tokens for user %s after reuse: %v", stored.UserID, revokeErr)
		}
		return nil, ErrInvalidRefreshToken
	}

	user, err := s.userRepo.FindByID(ctx, stored.UserID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidRefreshToken
		}
		return nil, err
	}
	if !user.IsActive {
		return nil, ErrInvalidCredentials
	}

	role, err := s.roleRepo.FindByID(ctx, user.RoleID)
	if err != nil {
		return nil, err
	}

	if role.Name != expectedRole {
		return nil, ErrInvalidRefreshToken
	}

	if err := s.refreshTokenRepo.RevokeRefreshToken(ctx, stored.ID); err != nil {
		return nil, err
	}

	return s.issueSession(ctx, user, role.Name)
}

func (s *AuthService) Logout(ctx context.Context, refreshToken string) error {
	if refreshToken == "" {
		return nil
	}

	stored, err := s.refreshTokenRepo.FindByTokenHash(ctx, utils.HashRefreshToken(refreshToken))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		return err
	}
	if stored.RevokedAt != nil {
		return nil
	}
	return s.refreshTokenRepo.RevokeRefreshToken(ctx, stored.ID)
}

func (s *AuthService) ChangePassword(ctx context.Context, userID uuid.UUID, currentPassword, newPassword string) error {
	if err := validatePassword(newPassword); err != nil {
		return err
	}

	user, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		return err
	}

	if err := bcrypt.CompareHashAndPassword(
		[]byte(user.PasswordHash),
		[]byte(currentPassword),
	); err != nil {
		return ErrInvalidCredentials
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	if err := s.userRepo.UpdatePassword(ctx, userID, string(hashedPassword)); err != nil {
		return err
	}
	return s.refreshTokenRepo.RevokeAllForUser(ctx, userID)
}

func (s *AuthService) ForgotPassword(ctx context.Context, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))

	user, err := s.userRepo.FindByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		return err
	}

	token, err := utils.GenerateResetToken()
	if err != nil {
		return err
	}

	now := time.Now().UTC()
	if err := s.passwordResetRepo.DeleteUnusedForUser(ctx, user.ID); err != nil {
		return err
	}
	if err := s.passwordResetRepo.Create(ctx, &models.PasswordReset{
		TokenHash: utils.HashResetToken(token),
		UserID:    user.ID,
		ExpiresAt: now.Add(resetTokenTTL),
		CreatedAt: now,
	}); err != nil {
		return err
	}

	if os.Getenv("DEV_RESET_TOKEN_LOG") == "1" {
		log.Printf("DEV ONLY: password reset token for %s: %s (valid 1h)", email, token)
	}
	return nil
}

func (s *AuthService) ResetPassword(ctx context.Context, token, newPassword string) error {
	if err := validatePassword(newPassword); err != nil {
		return err
	}

	stored, err := s.passwordResetRepo.FindByTokenHash(ctx, utils.HashResetToken(token))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrInvalidResetToken
		}
		return err
	}
	if stored.UsedAt != nil || !stored.ExpiresAt.After(time.Now().UTC()) {
		return ErrInvalidResetToken
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(newPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	if err := s.userRepo.UpdatePassword(ctx, stored.UserID, string(hashedPassword)); err != nil {
		return err
	}
	if err := s.passwordResetRepo.MarkUsed(ctx, stored.ID); err != nil {
		return err
	}
	return s.refreshTokenRepo.RevokeAllForUser(ctx, stored.UserID)
}

func (s *AuthService) PurgeExpiredRefreshTokens(ctx context.Context) (int64, error) {
	return s.refreshTokenRepo.PurgeExpired(ctx, 30*24*time.Hour)
}

func (s *AuthService) GetMe(ctx context.Context, userID uuid.UUID) (*UserProfileResponse, error) {
	res, err := s.userRepo.FindByID(ctx, userID)
	if err != nil {
		return nil, err
	}
	role, err := s.roleRepo.FindByID(ctx, res.RoleID)
	if err != nil {
		return nil, err
	}
	return &UserProfileResponse{
		ID:    res.ID,
		Name:  res.Name,
		Email: res.Email,
		Phone: res.Phone,
		Role:  role.Name,
	}, nil
}

func (s *AuthService) UpdateName(
	ctx context.Context,
	userID uuid.UUID,
	name string,
) (*UserProfileResponse, error) {
	name = strings.TrimSpace(name)
	if length := utf8.RuneCountInString(name); length < 3 || length > 150 {
		return nil, ErrInvalidName
	}
	if err := s.userRepo.UpdateName(ctx, userID, name); err != nil {
		return nil, err
	}
	return s.GetMe(ctx, userID)
}

func (s *AuthService) issueSession(
	ctx context.Context,
	user *models.User,
	roleName string,
) (*RegisterResponse, error) {
	accessToken, err := utils.GenerateJWT(user.ID, roleName, accessTokenTTL)
	if err != nil {
		return nil, err
	}

	refreshToken, err := utils.GenerateRefreshToken()
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	if err := s.refreshTokenRepo.AddRefreshToken(ctx, &models.RefreshToken{
		TokenHash: utils.HashRefreshToken(refreshToken),
		UserID:    user.ID,
		ExpiresAt: now.Add(refreshTokenTTL),
		CreatedAt: now,
	}); err != nil {
		return nil, err
	}

	return &RegisterResponse{
		User:         user,
		Role:         roleName,
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
	}, nil
}

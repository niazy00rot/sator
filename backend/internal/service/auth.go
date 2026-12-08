package service

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/utils"
)

const (
	accessTokenTTL  = 24 * time.Hour
	refreshTokenTTL = 7 * 24 * time.Hour
)

var (
	ErrEmailAlreadyExists  = errors.New("email already exists")
	ErrInvalidCredentials  = errors.New("invalid email or password")
	ErrAccountDisabled     = errors.New("account is disabled")
	ErrInvalidRefreshToken = errors.New("refresh token is invalid or expired")
	ErrInvalidName         = errors.New("name must contain between 3 and 150 characters")
)

type UserRepo interface {
	Create(ctx context.Context, user *models.User) error
	FindByEmail(ctx context.Context, email string) (*models.User, error)
	FindByID(ctx context.Context, id uuid.UUID) (*models.User, error)
	UpdateName(ctx context.Context, id uuid.UUID, name string) error
}

type RefreshTokenRepo interface {
	AddRefreshToken(ctx context.Context, rt *models.RefreshToken) error
	FindByTokenHash(ctx context.Context, tokenHash string) (*models.RefreshToken, error)
	RevokeRefreshToken(ctx context.Context, id uuid.UUID) error
}

type RoleRepo interface {
	FindIDByName(ctx context.Context, name string) (uuid.UUID, error)
	FindByID(ctx context.Context, id uuid.UUID) (*models.Role, error)
}

type AuthService struct {
	userRepo         UserRepo
	refreshTokenRepo RefreshTokenRepo
	roleRepo         RoleRepo
}

func NewAuthService(userRepo UserRepo, refreshTokenRepo RefreshTokenRepo, roleRepo RoleRepo) *AuthService {
	return &AuthService{
		userRepo:         userRepo,
		refreshTokenRepo: refreshTokenRepo,
		roleRepo:         roleRepo,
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

	existingUser, err := s.userRepo.FindByEmail(ctx, email)
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if existingUser != nil {
		return nil, ErrEmailAlreadyExists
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
		Phone:        strings.TrimSpace(input.Phone),
		RoleID:       roleID,
	}
	if err := s.userRepo.Create(ctx, user); err != nil {
		return nil, err
	}

	return s.issueSession(ctx, user, "customer")
}

func (s *AuthService) Login(
	ctx context.Context,
	input LoginRequest,
) (*RegisterResponse, error) {
	email := strings.ToLower(strings.TrimSpace(input.Email))

	user, err := s.userRepo.FindByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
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
		return nil, ErrAccountDisabled
	}

	role, err := s.roleRepo.FindByID(ctx, user.RoleID)
	if err != nil {
		return nil, err
	}

	return s.issueSession(ctx, user, role.Name)
}

func (s *AuthService) Refresh(ctx context.Context, refreshToken string) (*RegisterResponse, error) {
	stored, err := s.refreshTokenRepo.FindByTokenHash(ctx, utils.HashRefreshToken(refreshToken))
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvalidRefreshToken
		}
		return nil, err
	}
	if stored.RevokedAt != nil || !stored.ExpiresAt.After(time.Now().UTC()) {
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
		return nil, ErrAccountDisabled
	}

	role, err := s.roleRepo.FindByID(ctx, user.RoleID)
	if err != nil {
		return nil, err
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

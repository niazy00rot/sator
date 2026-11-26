package service

import (
	"context"
	"errors"
	"strings"
	"time"
	"github.com/google/uuid"
	"sator.local/backend/internal/models"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"sator.local/backend/internal/utils"
)

var ErrEmailAlreadyExists = errors.New("email already exists")

type UserRepo interface{
	Create(ctx context.Context,user *models.User)error
	FindByEmail(ctx context.Context,email string)(*models.User,error)
	FindByID(ctx context.Context,id uuid.UUID)(*models.User,error)
}

type RefreshTokenRepo interface {
	AddRefreshToken(ctx context.Context, rt *models.RefreshToken) error
	FindByTokenHash(ctx context.Context, tokenHash string) (*models.RefreshToken, error)
	RevokeRefreshToken(ctx context.Context, id uuid.UUID) error
}

type RoleRepo interface{
	FindIDByName(ctx context.Context, name string)(uuid.UUID,error)
	FindByID(ctx context.Context, id uuid.UUID)(*models.Role,error)
}

type AuthService struct{
	userRepo UserRepo
	refreshTokenRepo RefreshTokenRepo
	roleRepo RoleRepo
}

func NewAuthService(userRepo UserRepo, refreshTokenRepo RefreshTokenRepo, roleRepo RoleRepo)*AuthService{
	return &AuthService{
		userRepo:userRepo,
		refreshTokenRepo:refreshTokenRepo,
		roleRepo:roleRepo,
	}
}

type RegisterRequest struct{
	Name string `json:"name"`
	Email string `json:"email"`
	Password string `json:"password"`
	Phone string `json:"phone"`
}

type RegisterResponse struct{
	User *models.User `json:"user"`
	AccessToken string `json:"access_token"`
	RefreshToken string `json:"refresh_token"`
}

type LoginRequest struct{
	Email string `json:"email"`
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
) (*RegisterResponse, error){
	// Check if the email already exists
	existingUser, err := s.userRepo.FindByEmail(ctx, strings.ToLower(input.Email))
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if existingUser != nil {
		return nil, ErrEmailAlreadyExists
	}
	// Hash the password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(input.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	roleid, err := s.roleRepo.FindIDByName(ctx, "CUSTOMER")
	if err != nil {
		return nil, err
	}
	name := strings.TrimSpace(input.Name)
	phone := strings.TrimSpace(input.Phone)
	user := &models.User{
		Name: name,
		Email: strings.ToLower(input.Email),
		PasswordHash: string(hashedPassword),
		Phone: phone,
		Role_id: roleid,
	}

	err = s.userRepo.Create(ctx, user)
	if err != nil {
		return nil, err
	}

	refreshToken, err := utils.GenerateRefreshToken()
	if err != nil {
		return nil, err
	}
	rt := &models.RefreshToken{
		TokenHash: refreshToken,
		UserID:    user.ID,
		ExpiresAt: time.Now().UTC().Add(7 * 24 * time.Hour),
		CreatedAt: time.Now().UTC(),
	}
	err = s.refreshTokenRepo.AddRefreshToken(ctx, rt)
	if err != nil {
		return nil, err
	}

	// geretate access token
	accessToken, err := utils.GenerateJWT(user.ID, "CUSTOMER", 24*time.Hour)
	if err != nil {
		return nil, err
	}

	// declere a struct to hold the user and the tokens
	response := &RegisterResponse{
		User: user,
		AccessToken: accessToken,
		RefreshToken: refreshToken,
	}
	return response, nil
}

func (s *AuthService) Login(
	ctx context.Context,
	input LoginRequest,
) (*RegisterResponse,error){
	email := strings.ToLower(input.Email)
	user, err := s.userRepo.FindByEmail(ctx,email)
	if err != nil {
		return nil, err
	}
	if user == nil {
		return nil, errors.New("invalid email or password")
	}
	if err := bcrypt.CompareHashAndPassword(
		[]byte(user.PasswordHash),
		[]byte(input.Password),
	);
	err != nil {
		return nil, errors.New("invalid email or password")
	}
	// git role name by role id
	role, err := s.roleRepo.FindByID(ctx, user.Role_id)
	if err != nil {
		return nil, err
	}
	accessToken, err := utils.GenerateJWT(user.ID, role.Name, 24*time.Hour)
	if err != nil {
		return nil, err
	}

	refreshToken, err := utils.GenerateRefreshToken()
	if err != nil {
		return nil, err
	}

	err = s.refreshTokenRepo.AddRefreshToken(ctx, &models.RefreshToken{
		TokenHash: refreshToken,
		UserID:    user.ID,
		ExpiresAt: time.Now().UTC().Add(7 * 24 * time.Hour),
		CreatedAt: time.Now().UTC(),
	})
	if err != nil {
		return nil, err
	}
	response := &RegisterResponse{
		User: user,
		AccessToken: accessToken,
		RefreshToken: refreshToken,
	}
	return response,nil	

}

func (s *AuthService) Refresh(ctx context.Context, tokenHash string) (*RegisterResponse, error) {
	stored, err := s.refreshTokenRepo.FindByTokenHash(ctx, tokenHash)
	if err != nil {
		return nil, err
	}
	if stored.RevokedAt != (time.Time{}) || !stored.ExpiresAt.After(time.Now().UTC()) {
		return nil, errors.New("refresh token is invalid or expired")
	}

	user, err := s.userRepo.FindByID(ctx, stored.UserID)
	if err != nil {
		return nil, err
	}
	role, err := s.roleRepo.FindByID(ctx, user.Role_id)
	if err != nil {
		return nil, err
	}

	if err := s.refreshTokenRepo.RevokeRefreshToken(ctx, stored.ID); err != nil {
		return nil, err
	}
	accessToken, err := utils.GenerateJWT(user.ID, role.Name, 24*time.Hour)
	if err != nil {
		return nil, err
	}
	refreshToken, err := utils.GenerateRefreshToken()
	if err != nil {
		return nil, err
	}
	if err := s.refreshTokenRepo.AddRefreshToken(ctx, &models.RefreshToken{
		TokenHash: refreshToken,
		UserID:    user.ID,
		ExpiresAt: time.Now().UTC().Add(7 * 24 * time.Hour),
		CreatedAt: time.Now().UTC(),
	}); err != nil {
		return nil, err
	}

	return &RegisterResponse{User: user, AccessToken: accessToken, RefreshToken: refreshToken}, nil
}

func (s *AuthService) GetMe(ctx context.Context, userID uuid.UUID)(*UserProfileResponse,error){
	res,err := s.userRepo.FindByID(ctx,userID)
	if err != nil {
		return nil, err
	}
	role, err := s.roleRepo.FindByID(ctx,res.Role_id)
	if err != nil {
		return nil, err
	}
	user := &UserProfileResponse{
		ID:    res.ID,
		Name:  res.Name,
		Email: res.Email,
		Phone: res.Phone,
		Role:  role.Name,
	}
	return user,nil
}
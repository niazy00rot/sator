package service

import (
	"context"
	"github.com/google/uuid"
	"sator.local/backend/internal/repository"
)

type AuthorizationService struct {
    authzRepo *repository.AuthorizationRepository
}

func NewAuthorizationService(
    authzRepo *repository.AuthorizationRepository,
) *AuthorizationService {
    return &AuthorizationService{
        authzRepo: authzRepo,
    }
}

func (s *AuthorizationService) HasPermission(
    ctx context.Context,
    userID uuid.UUID,
    permissionName string,
) (bool, error) {

    return s.authzRepo.HasPermission(
        ctx,
        userID,
        permissionName,
    )
}

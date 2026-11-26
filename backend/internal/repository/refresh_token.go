package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
)


type RefreshTokenRepo struct{
	db *gorm.DB
}

func NewRefreshTokenRepo(db *gorm.DB) *RefreshTokenRepo{
	return &RefreshTokenRepo{
		db:db,
	}
}

func (r *RefreshTokenRepo) AddRefreshToken(ctx context.Context, rt *models.RefreshToken)error{
	res := r.db.WithContext(ctx).Create(rt)
	if res.Error !=nil{
		return res.Error
	}
	return nil
}

func (r *RefreshTokenRepo) FindByTokenHash(ctx context.Context, tokenHash string) (*models.RefreshToken, error) {
	var refreshToken models.RefreshToken
	res := r.db.WithContext(ctx).First(&refreshToken, "token_hash = ?", tokenHash)
	if res.Error != nil {
		return nil, res.Error
	}
	return &refreshToken, nil
}

func (r *RefreshTokenRepo) RevokeRefreshToken(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Model(&models.RefreshToken{}).
		Where("id = ?", id).
		Update("revoked_at", time.Now().UTC()).Error
}


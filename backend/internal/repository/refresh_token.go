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

// RevokeAllForUser revokes every still-valid refresh token of a user. Used
// after a suspected refresh-token theft (a revoked/expired token is
// presented again) and after a password change or reset, so all other
// sessions are killed at once.
func (r *RefreshTokenRepo) RevokeAllForUser(ctx context.Context, userID uuid.UUID) error {
	return r.db.WithContext(ctx).Model(&models.RefreshToken{}).
		Where("user_id = ? AND revoked_at IS NULL", userID).
		Update("revoked_at", time.Now().UTC()).Error
}

// PurgeExpired deletes refresh tokens that can never be used again: expired
// ones, and revoked ones older than olderThan. Keeps the table from growing
// unboundedly.
func (r *RefreshTokenRepo) PurgeExpired(ctx context.Context, olderThan time.Duration) (int64, error) {
	res := r.db.WithContext(ctx).
		Where("expires_at < ?", time.Now().UTC()).
		Or("revoked_at IS NOT NULL AND revoked_at < ?", time.Now().UTC().Add(-olderThan)).
		Delete(&models.RefreshToken{})
	return res.RowsAffected, res.Error
}


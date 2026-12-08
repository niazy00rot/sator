package repository

import (
	"context"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
)

type PasswordResetRepo struct {
	db *gorm.DB
}

func NewPasswordResetRepo(db *gorm.DB) *PasswordResetRepo {
	return &PasswordResetRepo{db: db}
}

func (r *PasswordResetRepo) Create(ctx context.Context, pr *models.PasswordReset) error {
	return r.db.WithContext(ctx).Create(pr).Error
}

func (r *PasswordResetRepo) FindByTokenHash(ctx context.Context, tokenHash string) (*models.PasswordReset, error) {
	var pr models.PasswordReset
	res := r.db.WithContext(ctx).First(&pr, "token_hash = ?", tokenHash)
	if res.Error != nil {
		return nil, res.Error
	}
	return &pr, nil
}

func (r *PasswordResetRepo) MarkUsed(ctx context.Context, id uuid.UUID) error {
	return r.db.WithContext(ctx).Model(&models.PasswordReset{}).
		Where("id = ?", id).
		Update("used_at", time.Now().UTC()).Error
}

// DeleteUnusedForUser drops any still-unused reset tokens of a user, so only
// the most recently issued token can be used.
func (r *PasswordResetRepo) DeleteUnusedForUser(ctx context.Context, userID uuid.UUID) error {
	return r.db.WithContext(ctx).
		Where("user_id = ? AND used_at IS NULL", userID).
		Delete(&models.PasswordReset{}).Error
}

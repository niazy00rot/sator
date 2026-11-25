package repository

import (
	"context"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type AuthorizationRepository struct {
	db *gorm.DB
}

func NewAuthorizationRepository(db *gorm.DB) *AuthorizationRepository {
	return &AuthorizationRepository{
		db: db,
	}
}

func (r *AuthorizationRepository) HasPermission(
	ctx context.Context,
	userID uuid.UUID,
	permissionName string,
) (bool, error) {
	var count int64
	err := r.db.WithContext(ctx).
		Table("users").
		Joins("JOIN roles ON roles.id = users.role_id").
		Joins("JOIN role_permissions ON role_permissions.role_id = roles.id").
		Joins("JOIN permissions ON permissions.id = role_permissions.permission_id").
		Where(
			"users.id = ? AND permissions.name = ? AND users.is_active = ?",
			userID,
			permissionName,
			true,
		).Count(&count).Error

	if err != nil {
		return false, err
	}
	return count > 0, nil
}

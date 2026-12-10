package repository

import (
	"context"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
)

type UserRepo struct {
	db *gorm.DB
}

func NewUserRepo(db *gorm.DB) *UserRepo {
	return &UserRepo{
		db: db,
	}
}

func (r *UserRepo) Create(ctx context.Context, user *models.User) error {
	res := r.db.WithContext(ctx).Create(user)
	return translate(res.Error)
}

func (r *UserRepo) FindByID(ctx context.Context, id uuid.UUID) (*models.User, error) {
	var user models.User
	res := r.db.WithContext(ctx).First(&user, "id=?", id)
	if res.Error != nil {
		return nil, res.Error
	}
	return &user, nil
}

func (r *UserRepo) FindByEmail(ctx context.Context, email string) (*models.User, error) {
	var user models.User
	res := r.db.WithContext(ctx).First(&user, "email=?", email)
	if res.Error != nil {
		return nil, res.Error
	}
	return &user, nil
}

func (r *UserRepo) FindByPhone(ctx context.Context, phone string) (*models.User, error) {
	var user models.User
	res := r.db.WithContext(ctx).First(&user, "phone=?", phone)
	if res.Error != nil {
		return nil, res.Error
	}
	return &user, nil
}

func (r *UserRepo) UpdateName(ctx context.Context, id uuid.UUID, name string) error {
	result := r.db.WithContext(ctx).Model(&models.User{}).Where("id = ?", id).Update("name", name)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *UserRepo) UpdatePassword(ctx context.Context, id uuid.UUID, passwordHash string) error {
	result := r.db.WithContext(ctx).Model(&models.User{}).Where("id = ?", id).Update("password_hash", passwordHash)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

func (r *UserRepo) ListByRole(ctx context.Context, roleName string, offset, limit int) ([]models.User, int64, error) {
	q := r.db.WithContext(ctx).Model(&models.User{}).
		Joins("JOIN roles ON roles.id = users.role_id").
		Where("roles.name = ? AND users.is_active = ?", roleName, true)

	var total int64
	if err := q.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, translate(err)
	}

	var users []models.User
	if err := q.Preload("Role").Order("users.name ASC").Offset(offset).Limit(limit).Find(&users).Error; err != nil {
		return nil, 0, translate(err)
	}
	return users, total, nil
}

// AdminUserUpdate carries the fields an admin may change on an account.
// Only non-nil fields are written.
type AdminUserUpdate struct {
	Name     *string
	Email    *string
	Phone    *string
	RoleID   *uuid.UUID
	IsActive *bool
}

func (r *UserRepo) UpdateAdmin(ctx context.Context, id uuid.UUID, upd AdminUserUpdate) error {
	changes := make(map[string]interface{})
	if upd.Name != nil {
		changes["name"] = *upd.Name
	}
	if upd.Email != nil {
		changes["email"] = *upd.Email
	}
	if upd.Phone != nil {
		changes["phone"] = *upd.Phone
	}
	if upd.RoleID != nil {
		changes["role_id"] = *upd.RoleID
	}
	if upd.IsActive != nil {
		changes["is_active"] = *upd.IsActive
	}
	if len(changes) == 0 {
		return nil
	}
	result := r.db.WithContext(ctx).Model(&models.User{}).Where("id = ?", id).Updates(changes)
	if result.Error != nil {
		return translate(result.Error)
	}
	if result.RowsAffected == 0 {
		return gorm.ErrRecordNotFound
	}
	return nil
}

// ListAdmin returns users for the admin list, newest first, including
// deactivated accounts. roleName (a DB role name) and search (matched
// against name or email, case-insensitive) are both optional.
func (r *UserRepo) ListAdmin(ctx context.Context, roleName, search string, offset, limit int) ([]models.User, int64, error) {
	q := r.db.WithContext(ctx).Model(&models.User{}).
		Joins("JOIN roles ON roles.id = users.role_id")
	if roleName != "" {
		q = q.Where("roles.name = ?", roleName)
	}
	if search != "" {
		like := "%" + search + "%"
		q = q.Where("users.name ILIKE ? OR users.email ILIKE ?", like, like)
	}

	var total int64
	if err := q.Session(&gorm.Session{}).Count(&total).Error; err != nil {
		return nil, 0, translate(err)
	}

	var users []models.User
	if err := q.Preload("Role").Order("users.created_at DESC, users.id DESC").Offset(offset).Limit(limit).Find(&users).Error; err != nil {
		return nil, 0, translate(err)
	}
	return users, total, nil
}

package repository

import(
	"context"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
	"github.com/google/uuid"
)

type UserRepo struct{
	db *gorm.DB
}

func NewUserRepo(db *gorm.DB) *UserRepo{
	return &UserRepo{
		db:db,
	}
}

func (r *UserRepo) Create(ctx context.Context, user *models.User)error{
	res := r.db.WithContext(ctx).Create(user)
	return res.Error
}

func (r *UserRepo)FindByID(ctx context.Context,id uuid.UUID)(*models.User,error){
	var user models.User
	res:= r.db.WithContext(ctx).First(&user,"id=?",id)
	if res.Error !=nil{
		return nil,res.Error
	}
	return &user,nil
}

func (r *UserRepo)FindByEmail(ctx context.Context,email string)(*models.User,error){
	var user models.User
	res := r.db.WithContext(ctx).First(&user,"email=?",email)
	if res.Error !=nil{
		return nil,res.Error
	}
	return &user,nil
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

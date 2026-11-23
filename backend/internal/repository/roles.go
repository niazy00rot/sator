package repository

import (
	"context"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
	"github.com/google/uuid"
	"time"
)

type RoleRepo struct{
	db *gorm.DB
}

func NewRoleRepo(db *gorm.DB) *RoleRepo{
	return &RoleRepo{
		db:db,
	}
}

// git role id by name 
func (r *RoleRepo) FindIDByName(ctx context.Context, name string)(uuid.UUID,error){
	var role models.Role
	res := r.db.WithContext(ctx).First(&role,"name=?",name)
	if res.Error != nil {
		return uuid.Nil, res.Error
	}
	return role.ID, nil
}

// add user role 

func (r *RoleRepo) AddUserRole(ctx context.Context, userID uuid.UUID, roleID uuid.UUID)error{
	userRole := models.UserRole{
		UserID: userID,
		RoleID: roleID,
		CreatedAt: time.Now(),
	}
	res := r.db.WithContext(ctx).Create(&userRole)
	if res.Error != nil {
		return res.Error
	}
	return nil
}

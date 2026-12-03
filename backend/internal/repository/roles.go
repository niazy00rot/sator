package repository

import (
	"context"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
	"github.com/google/uuid"
)

type RoleRepo struct{
	db *gorm.DB
}

func NewRoleRepo(db *gorm.DB) *RoleRepo{
	return &RoleRepo{
		db:db,
	}
}

func (r *RoleRepo) FindIDByName(ctx context.Context, name string)(uuid.UUID,error){
	var role models.Role
	res := r.db.WithContext(ctx).First(&role,"name=?",name)
	if res.Error != nil {
		return uuid.Nil, res.Error
	}
	return role.ID, nil
}

func (r *RoleRepo) FindByID(ctx context.Context, id uuid.UUID)(*models.Role,error){
	var role models.Role
	res := r.db.WithContext(ctx).First(&role,"id=?",id)
	if res.Error != nil {
		return nil, res.Error
	}
	return &role, nil
}

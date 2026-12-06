package service

import (
	"context"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/repository"
)

// DriverRoleName is the role held by delivery drivers.
const DriverRoleName = "delivery_man"

type DriverService struct {
	users *repository.UserRepo
}

func NewDriverService(users *repository.UserRepo) *DriverService {
	return &DriverService{users: users}
}

// ListDrivers returns active users holding the delivery_man role.
func (s *DriverService) ListDrivers(ctx context.Context, p dto.Pagination) ([]dto.DriverResponse, int64, error) {
	users, total, err := s.users.ListByRole(ctx, DriverRoleName, p.Offset(), p.PageSize)
	if err != nil {
		return nil, 0, mapRepoErr(err)
	}
	return dto.NewDriverResponses(users), total, nil
}

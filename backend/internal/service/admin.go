package service

import (
	"context"
	"errors"
	"fmt"
	"net/mail"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"sator.local/backend/internal/dto"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/repository"
)

// AdminUserRepo is the user storage the admin service needs: the auth
// service's user interface plus the admin list and update operations. The
// concrete *repository.UserRepo satisfies it.
type AdminUserRepo interface {
	UserRepo
	ListAdmin(ctx context.Context, roleName, search string, offset, limit int) ([]models.User, int64, error)
	UpdateAdmin(ctx context.Context, id uuid.UUID, upd repository.AdminUserUpdate) error
}

// knownDBRoles are the role names stored in the roles table. The admin
// user endpoints take these names (not the login URL slugs).
var knownDBRoles = []string{"customer", "restaurant_owner", "admin", "delivery_man"}

func isKnownDBRole(name string) bool {
	for _, role := range knownDBRoles {
		if role == name {
			return true
		}
	}
	return false
}

type AdminService struct {
	users AdminUserRepo
	roles RoleRepo
}

func NewAdminService(users AdminUserRepo, roles RoleRepo) *AdminService {
	return &AdminService{users: users, roles: roles}
}

func (s *AdminService) roleName(ctx context.Context, roleID uuid.UUID) (string, error) {
	role, err := s.roles.FindByID(ctx, roleID)
	if err != nil {
		return "", err
	}
	return role.Name, nil
}

func validateAdminName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if length := utf8.RuneCountInString(name); length < 1 || length > 150 {
		return "", fmt.Errorf("%w: name must be between 1 and 150 characters", ErrInvalidInput)
	}
	return name, nil
}

func validateAdminEmail(email string) (string, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	if len(email) == 0 || len(email) > 255 {
		return "", fmt.Errorf("%w: email must be a valid address of at most 255 characters", ErrInvalidInput)
	}
	if _, err := mail.ParseAddress(email); err != nil {
		return "", fmt.Errorf("%w: email must be a valid address", ErrInvalidInput)
	}
	return email, nil
}

// ListUsers returns accounts newest first, optionally filtered by role and
// by a name/email search. An unknown role filter is a 400, not an empty
// list, so a typo does not silently look like "no users".
func (s *AdminService) ListUsers(ctx context.Context, q dto.AdminUserListQuery) ([]dto.AdminUserResponse, int64, error) {
	if q.Role != "" && !isKnownDBRole(q.Role) {
		return nil, 0, fmt.Errorf("%w: unknown role %q", ErrInvalidInput, q.Role)
	}
	users, total, err := s.users.ListAdmin(ctx, q.Role, strings.TrimSpace(q.Search), q.Offset(), q.Limit)
	if err != nil {
		return nil, 0, mapRepoErr(err)
	}
	return dto.NewAdminUserResponses(users), total, nil
}

// CreateUser creates an account with any of the four roles. The email
// check runs first so a taken email answers with the same generic 409 as
// registration instead of leaking which addresses exist.
func (s *AdminService) CreateUser(ctx context.Context, req dto.CreateAdminUserRequest) (*dto.AdminUserResponse, error) {
	name, err := validateAdminName(req.Name)
	if err != nil {
		return nil, err
	}
	email, err := validateAdminEmail(req.Email)
	if err != nil {
		return nil, err
	}
	if err := validatePassword(req.Password); err != nil {
		return nil, err
	}
	if !isKnownDBRole(req.Role) {
		return nil, fmt.Errorf("%w: unknown role %q", ErrInvalidInput, req.Role)
	}

	existing, err := s.users.FindByEmail(ctx, email)
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if existing != nil {
		return nil, ErrEmailAlreadyExists
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}
	roleID, err := s.roles.FindIDByName(ctx, req.Role)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, fmt.Errorf("%w: unknown role %q", ErrInvalidInput, req.Role)
		}
		return nil, err
	}

	user := &models.User{
		Name:         name,
		Email:        email,
		PasswordHash: string(hashedPassword),
		Phone:        strings.TrimSpace(req.Phone),
		RoleID:       roleID,
		IsActive:     true,
	}
	if err := s.users.Create(ctx, user); err != nil {
		return nil, mapRepoErr(err)
	}

	roleName, err := s.roleName(ctx, user.RoleID)
	if err != nil {
		return nil, err
	}
	res := dto.NewAdminUserResponse(*user, roleName)
	return &res, nil
}

// UpdateUser changes an account. Guards: an admin cannot change their own
// role and cannot deactivate themself — otherwise the last admin could
// lock every admin out of the system. Other admins' accounts have no such
// restriction.
func (s *AdminService) UpdateUser(ctx context.Context, actorID, targetID uuid.UUID, req dto.UpdateAdminUserRequest) (*dto.AdminUserResponse, error) {
	target, err := s.users.FindByID(ctx, targetID)
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}

	isSelf := actorID == targetID
	if isSelf {
		if req.Role != nil {
			return nil, ErrForbidden
		}
		if req.IsActive != nil && !*req.IsActive {
			return nil, ErrForbidden
		}
	}

	upd := repository.AdminUserUpdate{}
	if req.Name != nil {
		name, err := validateAdminName(*req.Name)
		if err != nil {
			return nil, err
		}
		upd.Name = &name
	}
	if req.Email != nil {
		email, err := validateAdminEmail(*req.Email)
		if err != nil {
			return nil, err
		}
		if email != target.Email {
			existing, err := s.users.FindByEmail(ctx, email)
			if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, err
			}
			if existing != nil {
				return nil, ErrEmailAlreadyExists
			}
		}
		upd.Email = &email
	}
	if req.Phone != nil {
		phone := strings.TrimSpace(*req.Phone)
		if len(phone) > 20 {
			return nil, fmt.Errorf("%w: phone must be at most 20 characters", ErrInvalidInput)
		}
		upd.Phone = &phone
	}
	if req.Role != nil {
		if !isKnownDBRole(*req.Role) {
			return nil, fmt.Errorf("%w: unknown role %q", ErrInvalidInput, *req.Role)
		}
		roleID, err := s.roles.FindIDByName(ctx, *req.Role)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, fmt.Errorf("%w: unknown role %q", ErrInvalidInput, *req.Role)
			}
			return nil, err
		}
		upd.RoleID = &roleID
	}
	if req.IsActive != nil {
		upd.IsActive = req.IsActive
	}

	if err := s.users.UpdateAdmin(ctx, targetID, upd); err != nil {
		return nil, mapRepoErr(err)
	}

	updated, err := s.users.FindByID(ctx, targetID)
	if err != nil {
		return nil, mapRepoErr(err)
	}
	roleName, err := s.roleName(ctx, updated.RoleID)
	if err != nil {
		return nil, err
	}
	res := dto.NewAdminUserResponse(*updated, roleName)
	return &res, nil
}

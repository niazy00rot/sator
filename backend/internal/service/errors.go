package service

import (
	"errors"
	"fmt"

	"github.com/google/uuid"

	"sator.local/backend/internal/repository"
)

var (
	ErrNotFound     = errors.New("resource not found")
	ErrForbidden    = errors.New("you do not have access to this resource")
	ErrInvalidInput = errors.New("invalid input")
	ErrConflict     = errors.New("conflict")

	// ErrImageUploadNotConfigured is returned when the Cloudinary
	// environment variables are missing and image upload is disabled.
	ErrImageUploadNotConfigured = errors.New("image upload is not configured")
)

type Actor struct {
	UserID  uuid.UUID
	IsAdmin bool
}

func mapRepoErr(err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, repository.ErrNotFound):
		return ErrNotFound
	case errors.Is(err, repository.ErrUnknownCategory):
		return fmt.Errorf("%w: one or more category_ids do not exist", ErrInvalidInput)
	case errors.Is(err, repository.ErrOwnerHasRestaurant):
		return fmt.Errorf("%w: a restaurant account can only have one restaurant", ErrConflict)
	case errors.Is(err, repository.ErrDuplicate):
		return fmt.Errorf("%w: a record with the same unique value already exists", ErrConflict)
	case errors.Is(err, repository.ErrOrderNotClaimable):
		return fmt.Errorf("%w: order is no longer available to claim", ErrConflict)
	case errors.Is(err, repository.ErrInUse):
		return fmt.Errorf("%w: a related record does not exist, or the record is still referenced by other data", ErrConflict)
	}
	return err
}

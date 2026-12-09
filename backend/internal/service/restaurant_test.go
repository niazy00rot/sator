package service

import (
	"testing"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
)

func TestCanManageOnlyPrimaryOwnedRestaurant(t *testing.T) {
	ownerID := uuid.New()
	primaryID := uuid.New()
	otherOwnedID := uuid.New()
	otherOwnerID := uuid.New()

	actor := &Actor{UserID: ownerID}
	tests := []struct {
		name       string
		restaurant models.Restaurant
		primaryID  uuid.UUID
		actor      *Actor
		want       bool
	}{
		{
			name:       "primary restaurant owner",
			restaurant: models.Restaurant{ID: primaryID, OwnerID: ownerID},
			primaryID:  primaryID,
			actor:      actor,
			want:       true,
		},
		{
			name:       "additional restaurant for same owner",
			restaurant: models.Restaurant{ID: otherOwnedID, OwnerID: ownerID},
			primaryID:  primaryID,
			actor:      actor,
			want:       false,
		},
		{
			name:       "restaurant owned by another account",
			restaurant: models.Restaurant{ID: otherOwnedID, OwnerID: otherOwnerID},
			primaryID:  primaryID,
			actor:      actor,
			want:       false,
		},
		{
			name:       "admin can manage any restaurant",
			restaurant: models.Restaurant{ID: otherOwnedID, OwnerID: otherOwnerID},
			primaryID:  primaryID,
			actor:      &Actor{UserID: uuid.New(), IsAdmin: true},
			want:       true,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := canManage(tt.actor, &tt.restaurant, tt.primaryID); got != tt.want {
				t.Fatalf("canManage() = %v, want %v", got, tt.want)
			}
		})
	}
}

package service

import (
	"testing"

	"sator.local/backend/internal/models"

	"github.com/google/uuid"
)

func TestRestaurantHasCategoryOnlyForAssignedRestaurantCategories(t *testing.T) {
	assignedID := uuid.New()
	unassignedID := uuid.New()
	restaurant := &models.Restaurant{
		RestaurantCategories: []models.RestaurantCategory{
			{ID: assignedID, Name: "burgers"},
		},
	}

	if !restaurantHasCategory(restaurant, assignedID) {
		t.Fatal("assigned restaurant category was not accepted")
	}
	if restaurantHasCategory(restaurant, unassignedID) {
		t.Fatal("category not assigned to the restaurant was accepted")
	}
}

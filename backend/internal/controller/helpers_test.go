package controller

import (
	"context"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type fixedPermissionChecker bool

func (p fixedPermissionChecker) HasPermission(context.Context, uuid.UUID, string) (bool, error) {
	return bool(p), nil
}

func TestResolveUsesAuthenticatedRoleForAdmin(t *testing.T) {
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	userID := uuid.New()
	c.Set("user_id", userID.String())
	c.Set("auth_role", "admin")

	actor, err := (actorResolver{authz: fixedPermissionChecker(false)}).resolve(c)
	if err != nil {
		t.Fatal(err)
	}
	if actor == nil || actor.UserID != userID || !actor.IsAdmin {
		t.Fatalf("resolved actor = %#v, want admin actor for %s", actor, userID)
	}
}

func TestResolveDoesNotTreatRestaurantPermissionAsAdmin(t *testing.T) {
	gin.SetMode(gin.TestMode)
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	userID := uuid.New()
	c.Set("user_id", userID.String())
	c.Set("auth_role", "restaurant_owner")

	actor, err := (actorResolver{authz: fixedPermissionChecker(true)}).resolve(c)
	if err != nil {
		t.Fatal(err)
	}
	if actor == nil || actor.IsAdmin {
		t.Fatalf("resolved actor = %#v, want non-admin actor", actor)
	}
}

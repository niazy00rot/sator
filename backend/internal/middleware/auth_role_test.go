package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"sator.local/backend/internal/utils"
)

func testLoadUser(_ context.Context, _ uuid.UUID) (bool, bool, error) {
	return true, true, nil
}

func testToken(t *testing.T, userID uuid.UUID, role string, ttl time.Duration) string {
	t.Helper()
	token, err := utils.GenerateJWT(userID, role, ttl)
	if err != nil {
		t.Fatal(err)
	}
	return token
}

func testAuthEngine(t *testing.T, roles ...RoleSlug) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.GET("/shared", Authenticate(testLoadUser, roles...), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"role": c.GetString("auth_role")})
	})
	engine.GET("/public", OptionalAuthenticate(), func(c *gin.Context) {
		userID, _ := c.Get("user_id")
		c.JSON(http.StatusOK, gin.H{"user_id": userID})
	})
	return engine
}

func TestAuthenticateOriginPicksTheAppSession(t *testing.T) {
	t.Setenv("JWT_SECRET", "test-jwt-secret-that-is-at-least-32-chars")
	customerID := uuid.New()
	restaurantID := uuid.New()
	adminID := uuid.New()
	engine := testAuthEngine(t, AllRoleSlugs()...)

	both := func(req *http.Request) {
		req.AddCookie(&http.Cookie{Name: "customer_access_token", Value: testToken(t, customerID, "customer", 15*time.Minute)})
		req.AddCookie(&http.Cookie{Name: "restaurant_access_token", Value: testToken(t, restaurantID, "restaurant_owner", 15*time.Minute)})
		req.AddCookie(&http.Cookie{Name: "admin_access_token", Value: testToken(t, adminID, "admin", 15*time.Minute)})
	}

	req := httptest.NewRequest(http.MethodGet, "/shared", nil)
	req.Header.Set("Origin", "https://sator-restaurant.vercel.app")
	both(req)
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("restaurant Origin status = %d, want %d: %s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if got := rec.Body.String(); got != `{"role":"restaurant_owner"}` {
		t.Fatalf("restaurant Origin body = %s, want restaurant_owner", got)
	}

	req = httptest.NewRequest(http.MethodGet, "/shared", nil)
	req.Header.Set("Origin", "https://satorgo.vercel.app")
	both(req)
	rec = httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("customer Origin status = %d, want %d", rec.Code, http.StatusOK)
	}
	if got := rec.Body.String(); got != `{"role":"customer"}` {
		t.Fatalf("customer Origin body = %s, want customer", got)
	}

	req = httptest.NewRequest(http.MethodGet, "/shared", nil)
	req.Header.Set("Origin", "https://sator-admin.vercel.app")
	both(req)
	rec = httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("admin Origin status = %d, want %d", rec.Code, http.StatusOK)
	}
	if got := rec.Body.String(); got != `{"role":"admin"}` {
		t.Fatalf("admin Origin body = %s, want admin", got)
	}
}

func TestAuthenticateOriginBlocksCrossAppLeak(t *testing.T) {
	t.Setenv("JWT_SECRET", "test-jwt-secret-that-is-at-least-32-chars")
	customerID := uuid.New()
	engine := testAuthEngine(t, AllRoleSlugs()...)

	req := httptest.NewRequest(http.MethodGet, "/shared", nil)
	req.Header.Set("Origin", "https://sator-restaurant.vercel.app")
	req.AddCookie(&http.Cookie{Name: "customer_access_token", Value: testToken(t, customerID, "customer", 15*time.Minute)})
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("restaurant Origin with only a customer cookie status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}

	req = httptest.NewRequest(http.MethodGet, "/shared", nil)
	req.Header.Set("Origin", "https://sator-restaurant.vercel.app")
	req.AddCookie(&http.Cookie{Name: "restaurant_access_token", Value: testToken(t, uuid.New(), "restaurant_owner", -time.Minute)})
	req.AddCookie(&http.Cookie{Name: "customer_access_token", Value: testToken(t, customerID, "customer", 15*time.Minute)})
	rec = httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("restaurant Origin with expired restaurant token status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}
}

func TestAuthenticateSingleRoleGroup(t *testing.T) {
	t.Setenv("JWT_SECRET", "test-jwt-secret-that-is-at-least-32-chars")
	customerID := uuid.New()
	engine := testAuthEngine(t, RoleCustomer)

	req := httptest.NewRequest(http.MethodGet, "/shared", nil)
	req.AddCookie(&http.Cookie{Name: "restaurant_access_token", Value: testToken(t, uuid.New(), "restaurant_owner", 15*time.Minute)})
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("customer group with restaurant cookie status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}

	req = httptest.NewRequest(http.MethodGet, "/shared", nil)
	req.AddCookie(&http.Cookie{Name: "customer_access_token", Value: testToken(t, customerID, "customer", 15*time.Minute)})
	rec = httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("customer group with customer cookie status = %d, want %d", rec.Code, http.StatusOK)
	}
}

func TestAuthenticateForRoleParam(t *testing.T) {
	t.Setenv("JWT_SECRET", "test-jwt-secret-that-is-at-least-32-chars")
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.GET("/api/auth/:role/me", AuthenticateForRoleParam(testLoadUser), func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"role": c.GetString("auth_role")})
	})

	customerID := uuid.New()
	customerToken := testToken(t, customerID, "customer", 15*time.Minute)

	req := httptest.NewRequest(http.MethodGet, "/api/auth/customer/me", nil)
	req.AddCookie(&http.Cookie{Name: "customer_access_token", Value: customerToken})
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("customer /me status = %d, want %d", rec.Code, http.StatusOK)
	}

	req = httptest.NewRequest(http.MethodGet, "/api/auth/restaurant/me", nil)
	req.AddCookie(&http.Cookie{Name: "customer_access_token", Value: customerToken})
	rec = httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("restaurant /me with customer cookie status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}

	req = httptest.NewRequest(http.MethodGet, "/api/auth/bogus/me", nil)
	rec = httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unknown role status = %d, want %d", rec.Code, http.StatusNotFound)
	}
}

func TestOptionalAuthenticatePicksAnyValidRole(t *testing.T) {
	t.Setenv("JWT_SECRET", "test-jwt-secret-that-is-at-least-32-chars")
	engine := testAuthEngine(t, AllRoleSlugs()...)
	customerID := uuid.New()

	req := httptest.NewRequest(http.MethodGet, "/public", nil)
	req.AddCookie(&http.Cookie{Name: "customer_access_token", Value: testToken(t, customerID, "customer", 15*time.Minute)})
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("public with valid token status = %d, want %d", rec.Code, http.StatusOK)
	}
	if got := rec.Body.String(); got != `{"user_id":"`+customerID.String()+`"}` {
		t.Fatalf("public body = %s, want the customer user id", got)
	}

	req = httptest.NewRequest(http.MethodGet, "/public", nil)
	rec = httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("public anonymous status = %d, want %d", rec.Code, http.StatusOK)
	}
}

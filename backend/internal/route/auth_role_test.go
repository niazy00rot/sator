package route

// HTTP-level tests for the role-scoped auth endpoints. Each login role has
// its own cookie pair, so the tests drive a real gin router with in-memory
// fake repositories and assert the sessions stay separate: a customer
// login must not create a restaurant session, logging out of one role
// must not touch the others, and the generic endpoints must be gone.

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/models"
	"sator.local/backend/internal/service"
)

const testPassword = "TestPass123"

type fakeUserRepo struct {
	byID    map[uuid.UUID]*models.User
	byEmail map[string]*models.User
	byPhone map[string]*models.User
}

func (f *fakeUserRepo) Create(_ context.Context, user *models.User) error {
	if user.ID == uuid.Nil {
		user.ID = uuid.New()
	}
	f.byID[user.ID] = user
	f.byEmail[user.Email] = user
	if user.Phone != "" {
		if f.byPhone == nil {
			f.byPhone = map[string]*models.User{}
		}
		f.byPhone[user.Phone] = user
	}
	return nil
}

func (f *fakeUserRepo) FindByEmail(_ context.Context, email string) (*models.User, error) {
	user, ok := f.byEmail[email]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	return user, nil
}

func (f *fakeUserRepo) FindByPhone(_ context.Context, phone string) (*models.User, error) {
	user, ok := f.byPhone[phone]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	return user, nil
}

func (f *fakeUserRepo) FindByID(_ context.Context, id uuid.UUID) (*models.User, error) {
	user, ok := f.byID[id]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	return user, nil
}

func (f *fakeUserRepo) UpdateName(_ context.Context, id uuid.UUID, name string) error {
	user, ok := f.byID[id]
	if !ok {
		return gorm.ErrRecordNotFound
	}
	user.Name = name
	return nil
}

func (f *fakeUserRepo) UpdatePassword(_ context.Context, id uuid.UUID, passwordHash string) error {
	user, ok := f.byID[id]
	if !ok {
		return gorm.ErrRecordNotFound
	}
	user.PasswordHash = passwordHash
	return nil
}

type fakeRefreshRepo struct {
	byHash map[string]*models.RefreshToken
}

func (f *fakeRefreshRepo) AddRefreshToken(_ context.Context, rt *models.RefreshToken) error {
	if rt.ID == uuid.Nil {
		rt.ID = uuid.New()
	}
	f.byHash[rt.TokenHash] = rt
	return nil
}

func (f *fakeRefreshRepo) FindByTokenHash(_ context.Context, tokenHash string) (*models.RefreshToken, error) {
	rt, ok := f.byHash[tokenHash]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	return rt, nil
}

func (f *fakeRefreshRepo) RevokeRefreshToken(_ context.Context, id uuid.UUID) error {
	now := time.Now().UTC()
	for _, rt := range f.byHash {
		if rt.ID == id {
			rt.RevokedAt = &now
		}
	}
	return nil
}

func (f *fakeRefreshRepo) RevokeAllForUser(_ context.Context, userID uuid.UUID) error {
	now := time.Now().UTC()
	for _, rt := range f.byHash {
		if rt.UserID == userID {
			rt.RevokedAt = &now
		}
	}
	return nil
}

func (f *fakeRefreshRepo) PurgeExpired(_ context.Context, _ time.Duration) (int64, error) {
	return 0, nil
}

type fakePasswordResetRepo struct{}

func (fakePasswordResetRepo) Create(_ context.Context, _ *models.PasswordReset) error {
	return nil
}

func (fakePasswordResetRepo) FindByTokenHash(_ context.Context, _ string) (*models.PasswordReset, error) {
	return nil, gorm.ErrRecordNotFound
}

func (fakePasswordResetRepo) MarkUsed(_ context.Context, _ uuid.UUID) error { return nil }

func (fakePasswordResetRepo) DeleteUnusedForUser(_ context.Context, _ uuid.UUID) error {
	return nil
}

type fakeRoleRepo struct {
	byName map[string]*models.Role
	byID   map[uuid.UUID]*models.Role
}

func (f *fakeRoleRepo) FindIDByName(_ context.Context, name string) (uuid.UUID, error) {
	role, ok := f.byName[name]
	if !ok {
		return uuid.Nil, gorm.ErrRecordNotFound
	}
	return role.ID, nil
}

func (f *fakeRoleRepo) FindByID(_ context.Context, id uuid.UUID) (*models.Role, error) {
	role, ok := f.byID[id]
	if !ok {
		return nil, gorm.ErrRecordNotFound
	}
	return role, nil
}

type stubPermissionChecker struct{}

func (stubPermissionChecker) HasPermission(_ context.Context, _ uuid.UUID, _ string) (bool, error) {
	return true, nil
}

// cookieJar tracks Set-Cookie headers across requests, the way a browser
// would: login sets the role's cookies, logout clears them again.
type cookieJar struct {
	cookies map[string]string
}

func newCookieJar() *cookieJar { return &cookieJar{cookies: map[string]string{}} }

func (j *cookieJar) apply(resp *http.Response) {
	for _, setCookie := range resp.Header["Set-Cookie"] {
		parts := strings.SplitN(setCookie, ";", 2)
		kv := strings.SplitN(strings.TrimSpace(parts[0]), "=", 2)
		if len(kv) != 2 {
			continue
		}
		if kv[1] == "" {
			delete(j.cookies, kv[0])
		} else {
			j.cookies[kv[0]] = kv[1]
		}
	}
}

func (j *cookieJar) header() string {
	var pairs []string
	for name, value := range j.cookies {
		pairs = append(pairs, name+"="+value)
	}
	return strings.Join(pairs, "; ")
}

func (j *cookieJar) has(name string) bool {
	_, ok := j.cookies[name]
	return ok
}

func setupAuthRouter(t *testing.T) (*gin.Engine, *fakeUserRepo) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	t.Setenv("JWT_SECRET", "test-jwt-secret-that-is-at-least-32-chars")

	roles := map[string]*models.Role{}
	roleRepo := &fakeRoleRepo{byName: roles, byID: map[uuid.UUID]*models.Role{}}
	for _, name := range []string{"customer", "restaurant_owner", "admin", "delivery_man"} {
		role := &models.Role{ID: uuid.New(), Name: name}
		roles[name] = role
		roleRepo.byID[role.ID] = role
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(testPassword), bcrypt.DefaultCost)
	if err != nil {
		t.Fatal(err)
	}
	users := &fakeUserRepo{byID: map[uuid.UUID]*models.User{}, byEmail: map[string]*models.User{}}
	for email, roleName := range map[string]string{
		"customer1@sator.local":   "customer",
		"restaurant1@sator.local": "restaurant_owner",
		"admin@sator.local":       "admin",
		"driver1@sator.local":     "delivery_man",
	} {
		user := &models.User{
			ID:           uuid.New(),
			Name:         email,
			Email:        email,
			PasswordHash: string(hash),
			IsActive:     true,
			RoleID:       roles[roleName].ID,
		}
		users.byID[user.ID] = user
		users.byEmail[user.Email] = user
	}

	authSvc := service.NewAuthService(users, &fakeRefreshRepo{byHash: map[string]*models.RefreshToken{}}, fakePasswordResetRepo{}, roleRepo)
	loadUser := func(ctx context.Context, id uuid.UUID) (bool, bool, error) {
		user, err := users.FindByID(ctx, id)
		if err != nil {
			return false, false, nil
		}
		return user.IsActive, true, nil
	}

	engine := gin.New()
	RegisterAuthRouter(engine.Group("/api"), controller.NewAuthController(authSvc), stubPermissionChecker{}, loadUser)
	return engine, users
}

func doRequest(t *testing.T, engine *gin.Engine, method, path string, body any, jar *cookieJar) *httptest.ResponseRecorder {
	t.Helper()
	var reader *bytes.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		reader = bytes.NewReader(encoded)
	} else {
		reader = bytes.NewReader(nil)
	}
	req := httptest.NewRequest(method, path, reader)
	req.Header.Set("Content-Type", "application/json")
	if jar != nil {
		if header := jar.header(); header != "" {
			req.Header.Set("Cookie", header)
		}
	}
	rec := httptest.NewRecorder()
	engine.ServeHTTP(rec, req)
	if jar != nil {
		jar.apply(rec.Result())
	}
	return rec
}

func login(t *testing.T, engine *gin.Engine, role, email, password string, jar *cookieJar) *httptest.ResponseRecorder {
	t.Helper()
	return doRequest(t, engine, http.MethodPost, "/api/auth/"+role+"/login", map[string]string{
		"email": email, "password": password,
	}, jar)
}

func TestRoleLoginSetsOnlyItsOwnCookies(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	jar := newCookieJar()

	rec := login(t, engine, "customer", "customer1@sator.local", testPassword, jar)
	if rec.Code != http.StatusOK {
		t.Fatalf("customer login status = %d, want %d: %s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if !jar.has("customer_access_token") || !jar.has("customer_refresh_token") {
		t.Fatalf("customer login did not set the customer cookies: %v", jar.cookies)
	}
	for _, name := range []string{"access_token", "refresh_token", "restaurant_access_token", "restaurant_refresh_token", "admin_access_token", "driver_access_token"} {
		if jar.has(name) {
			t.Fatalf("customer login unexpectedly set cookie %q", name)
		}
	}
}

func TestRoleLoginRejectsWrongRole(t *testing.T) {
	engine, _ := setupAuthRouter(t)

	// A customer signing in at the restaurant endpoint: generic 401, and
	// no session of any kind is created.
	jar := newCookieJar()
	rec := login(t, engine, "restaurant", "customer1@sator.local", testPassword, jar)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("wrong-role login status = %d, want %d: %s", rec.Code, http.StatusUnauthorized, rec.Body.String())
	}
	if len(jar.cookies) != 0 {
		t.Fatalf("wrong-role login set cookies: %v", jar.cookies)
	}

	// Wrong password at the right endpoint: same generic 401.
	rec = login(t, engine, "customer", "customer1@sator.local", "wrong-password", jar)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("wrong-password login status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}
}

func TestRoleLoginRejectsUnknownRole(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	rec := login(t, engine, "bogus", "customer1@sator.local", testPassword, newCookieJar())
	if rec.Code != http.StatusNotFound {
		t.Fatalf("unknown-role login status = %d, want %d", rec.Code, http.StatusNotFound)
	}
}

func TestMeAcceptsOnlyItsOwnRoleCookie(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	jar := newCookieJar()
	if rec := login(t, engine, "customer", "customer1@sator.local", testPassword, jar); rec.Code != http.StatusOK {
		t.Fatalf("login failed: %d", rec.Code)
	}

	rec := doRequest(t, engine, http.MethodGet, "/api/auth/customer/me", nil, jar)
	if rec.Code != http.StatusOK {
		t.Fatalf("customer /me status = %d, want %d: %s", rec.Code, http.StatusOK, rec.Body.String())
	}

	// The customer cookies do not authenticate the restaurant endpoint.
	rec = doRequest(t, engine, http.MethodGet, "/api/auth/restaurant/me", nil, jar)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("restaurant /me with customer cookies status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}

	// ... nor the admin or driver endpoints.
	for _, role := range []string{"admin", "driver"} {
		rec = doRequest(t, engine, http.MethodGet, "/api/auth/"+role+"/me", nil, jar)
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("%s /me with customer cookies status = %d, want %d", role, rec.Code, http.StatusUnauthorized)
		}
	}
}

func TestSimultaneousSessionsAndRoleLogout(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	jar := newCookieJar()

	if rec := login(t, engine, "customer", "customer1@sator.local", testPassword, jar); rec.Code != http.StatusOK {
		t.Fatalf("customer login failed: %d", rec.Code)
	}
	if rec := login(t, engine, "restaurant", "restaurant1@sator.local", testPassword, jar); rec.Code != http.StatusOK {
		t.Fatalf("restaurant login failed: %d", rec.Code)
	}

	// Both sessions live side by side in one jar.
	for _, role := range []string{"customer", "restaurant"} {
		rec := doRequest(t, engine, http.MethodGet, "/api/auth/"+role+"/me", nil, jar)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s /me status = %d, want %d", role, rec.Code, http.StatusOK)
		}
	}

	// Logging out of the customer session clears only the customer
	// cookies; the restaurant session survives untouched.
	rec := doRequest(t, engine, http.MethodPost, "/api/auth/customer/logout", nil, jar)
	if rec.Code != http.StatusOK {
		t.Fatalf("customer logout status = %d, want %d", rec.Code, http.StatusOK)
	}
	if jar.has("customer_access_token") || jar.has("customer_refresh_token") {
		t.Fatalf("customer logout did not clear the customer cookies: %v", jar.cookies)
	}
	if !jar.has("restaurant_access_token") || !jar.has("restaurant_refresh_token") {
		t.Fatalf("customer logout cleared the restaurant cookies: %v", jar.cookies)
	}

	rec = doRequest(t, engine, http.MethodGet, "/api/auth/customer/me", nil, jar)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("customer /me after logout status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}
	rec = doRequest(t, engine, http.MethodGet, "/api/auth/restaurant/me", nil, jar)
	if rec.Code != http.StatusOK {
		t.Fatalf("restaurant /me after customer logout status = %d, want %d", rec.Code, http.StatusOK)
	}
}

func TestRoleRefresh(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	jar := newCookieJar()
	if rec := login(t, engine, "customer", "customer1@sator.local", testPassword, jar); rec.Code != http.StatusOK {
		t.Fatalf("login failed: %d", rec.Code)
	}
	oldRefresh := jar.cookies["customer_refresh_token"]

	rec := doRequest(t, engine, http.MethodPost, "/api/auth/customer/refresh", nil, jar)
	if rec.Code != http.StatusOK {
		t.Fatalf("customer refresh status = %d, want %d: %s", rec.Code, http.StatusOK, rec.Body.String())
	}
	if jar.cookies["customer_refresh_token"] == oldRefresh {
		t.Fatalf("refresh did not rotate the refresh token")
	}

	// The rotated-out refresh token is revoked: presenting it again is
	// reuse, so it is rejected (and revokes the whole token family).
	stale := newCookieJar()
	stale.cookies["customer_refresh_token"] = oldRefresh
	rec = doRequest(t, engine, http.MethodPost, "/api/auth/customer/refresh", nil, stale)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("refresh with a revoked token status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}

	// A refresh token presented at another role's endpoint is rejected.
	other := newCookieJar()
	if rec := login(t, engine, "restaurant", "restaurant1@sator.local", testPassword, other); rec.Code != http.StatusOK {
		t.Fatalf("restaurant login failed: %d", rec.Code)
	}
	rec = doRequest(t, engine, http.MethodPost, "/api/auth/customer/refresh", nil, other)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("customer refresh with a restaurant token status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}
}

func TestRegisterIssuesCustomerSession(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	jar := newCookieJar()
	rec := doRequest(t, engine, http.MethodPost, "/api/auth/register", map[string]string{
		"name": "New Customer", "email": "new@sator.local", "password": testPassword,
	}, jar)
	if rec.Code != http.StatusCreated {
		t.Fatalf("register status = %d, want %d: %s", rec.Code, http.StatusCreated, rec.Body.String())
	}
	if !jar.has("customer_access_token") || !jar.has("customer_refresh_token") {
		t.Fatalf("register did not set the customer cookies: %v", jar.cookies)
	}
}

func TestRolePatchMe(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	jar := newCookieJar()
	if rec := login(t, engine, "customer", "customer1@sator.local", testPassword, jar); rec.Code != http.StatusOK {
		t.Fatalf("login failed: %d", rec.Code)
	}

	rec := doRequest(t, engine, http.MethodPatch, "/api/auth/customer/me", map[string]string{"name": "Renamed Customer"}, jar)
	if rec.Code != http.StatusOK {
		t.Fatalf("PATCH customer /me status = %d, want %d: %s", rec.Code, http.StatusOK, rec.Body.String())
	}
	var body struct {
		Data struct {
			Name string `json:"name"`
		} `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Data.Name != "Renamed Customer" {
		t.Fatalf("updated name = %q, want %q", body.Data.Name, "Renamed Customer")
	}

	// The customer session cannot update the name through the restaurant
	// endpoint.
	rec = doRequest(t, engine, http.MethodPatch, "/api/auth/restaurant/me", map[string]string{"name": "Nope"}, jar)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("PATCH restaurant /me with customer cookies status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}
}

func TestGenericAuthEndpointsAreGone(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	jar := newCookieJar()
	if rec := login(t, engine, "customer", "customer1@sator.local", testPassword, jar); rec.Code != http.StatusOK {
		t.Fatalf("login failed: %d", rec.Code)
	}

	cases := []struct{ method, path string }{
		{http.MethodPost, "/api/auth/login"},
		{http.MethodPost, "/api/auth/refresh"},
		{http.MethodPost, "/api/auth/logout"},
		{http.MethodGet, "/api/auth/me"},
		{http.MethodPost, "/api/auth/change-password"},
		{http.MethodPatch, "/api/auth/me"},
	}
	for _, tc := range cases {
		rec := doRequest(t, engine, tc.method, tc.path, map[string]string{"email": "x@y.zz", "password": "whatever"}, jar)
		if rec.Code != http.StatusNotFound {
			t.Fatalf("generic %s %s status = %d, want %d", tc.method, tc.path, rec.Code, http.StatusNotFound)
		}
	}
}

func TestRoleChangePasswordRevokesSession(t *testing.T) {
	engine, _ := setupAuthRouter(t)
	jar := newCookieJar()
	if rec := login(t, engine, "customer", "customer1@sator.local", testPassword, jar); rec.Code != http.StatusOK {
		t.Fatalf("login failed: %d", rec.Code)
	}

	// Wrong current password: generic 401, session untouched.
	rec := doRequest(t, engine, http.MethodPost, "/api/auth/customer/change-password", map[string]string{
		"current_password": "not-the-password", "new_password": "NewPass456",
	}, jar)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("change-password with wrong current status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}

	rec = doRequest(t, engine, http.MethodPost, "/api/auth/customer/change-password", map[string]string{
		"current_password": testPassword, "new_password": "NewPass456",
	}, jar)
	if rec.Code != http.StatusOK {
		t.Fatalf("change-password status = %d, want %d: %s", rec.Code, http.StatusOK, rec.Body.String())
	}

	// The pre-change refresh token is revoked along with every other
	// session of the user.
	rec = doRequest(t, engine, http.MethodPost, "/api/auth/customer/refresh", nil, jar)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("refresh after change-password status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}

	// The new password works at the customer endpoint, and still not at
	// the restaurant endpoint.
	if rec := login(t, engine, "customer", "customer1@sator.local", "NewPass456", newCookieJar()); rec.Code != http.StatusOK {
		t.Fatalf("login with new password failed: %d", rec.Code)
	}
	if rec := login(t, engine, "restaurant", "customer1@sator.local", "NewPass456", newCookieJar()); rec.Code != http.StatusUnauthorized {
		t.Fatalf("restaurant login with a customer account status = %d, want %d", rec.Code, http.StatusUnauthorized)
	}
}

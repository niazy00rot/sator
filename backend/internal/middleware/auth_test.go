package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"sator.local/backend/internal/utils"
)

func TestAuthenticateAcceptsTokenGeneratedWithConfiguredSecret(t *testing.T) {
	t.Setenv("jwt_secret", "test-secret")
	gin.SetMode(gin.TestMode)

	token, err := utils.GenerateJWT(uuid.New(), "CUSTOMER", time.Minute)
	if err != nil {
		t.Fatalf("generate access token: %v", err)
	}

	router := gin.New()
	router.GET("/api/auth/me", Authenticate(), func(c *gin.Context) {
		c.Status(http.StatusOK)
	})

	request := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	request.AddCookie(&http.Cookie{Name: "access_token", Value: token})
	response := httptest.NewRecorder()

	router.ServeHTTP(response, request)

	if response.Code != http.StatusOK {
		t.Fatalf("expected status %d, got %d: %s", http.StatusOK, response.Code, response.Body.String())
	}
}

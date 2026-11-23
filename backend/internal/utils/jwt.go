package utils
import (
	"errors"
	"os"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

type JWTClaims struct {
	UserID uuid.UUID `json:"user_id"`
	Role string `json:"role"`
	jwt.RegisteredClaims
}

func GenerateJWT(userID uuid.UUID, role string, expiration time.Duration) (string, error) {
	calims := JWTClaims{
		UserID: userID,
		Role: role,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(expiration)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	secretKey := os.Getenv("jwt_secret")
	if secretKey == "" {
		return "", errors.New("jwt_secret environment variable is required")
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, calims)
	return token.SignedString([]byte(secretKey))
}


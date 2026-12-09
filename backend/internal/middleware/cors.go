package middleware

import (
	"net/http"
	"os"
	"strings"

	"github.com/gin-gonic/gin"
)

func AllowedOrigins() map[string]struct{} {
	allowedOrigins := make(map[string]struct{})
	configuredOrigins := strings.Join([]string{
		"http://localhost:3000",
		"http://localhost:3001",
		"http://localhost:3002",
		"http://localhost:8081",
		"http://localhost:8082",
		"https://satorgo.vercel.app",
		"https://sator-admin.vercel.app",
		"https://sator-restaurant.vercel.app",
		os.Getenv("CORS_ALLOWED_ORIGINS"),
	}, ",")
	for _, origin := range strings.Split(configuredOrigins, ",") {
		origin = strings.TrimSpace(origin)
		if origin != "" {
			allowedOrigins[origin] = struct{}{}
		}
	}
	return allowedOrigins
}

func AllowedOrigin(origin string) bool {
	if origin == "" {
		return false
	}
	_, ok := AllowedOrigins()[origin]
	return ok
}

func CORS() gin.HandlerFunc {
	allowedOrigins := AllowedOrigins()

	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		c.Header("Vary", "Origin")
		if _, ok := allowedOrigins[origin]; ok && origin != "" {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			c.Header("Access-Control-Allow-Headers", "Origin, Content-Type, Accept, Authorization")
			c.Header("Access-Control-Max-Age", "86400")
		}

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}

		c.Next()
	}
}

package main

import (
	"log"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"

	"sator.local/backend/internal/config/database"
	authController "sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/repository"
	authRoutes "sator.local/backend/internal/route"
	authService "sator.local/backend/internal/service"
)

func main() {
	db, err := database.ConnectDatabase()
	if err != nil {
		panic("Failed to connect to the database: " + err.Error())
	}
	userRepo := repository.NewUserRepo(db)
	refreshTokenRepo := repository.NewRefreshTokenRepo(db)
	roleRepo := repository.NewRoleRepo(db)
	service := authService.NewAuthService(userRepo, refreshTokenRepo, roleRepo)
	controller := authController.NewAuthController(service)

	router := gin.Default()
	router.Use(middleware.CORS())

	healthHandler := func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	}
	router.GET("/", healthHandler)
	router.HEAD("/", healthHandler)
	router.GET("/health", healthHandler)

	api := router.Group("/api")
	authRoutes.RegisterAuthRouter(api, controller)
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("Starting server on :%s", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatal("Failed to start server: ", err)
	}
}

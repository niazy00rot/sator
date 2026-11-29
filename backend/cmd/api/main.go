package main

import (
	"log"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"

	"sator.local/backend/internal/config/database"
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/repository"
	"sator.local/backend/internal/route"
	"sator.local/backend/internal/service"
)

func main() {
	db, err := database.ConnectDatabase()
	if err != nil {
		log.Fatal("Failed to connect to the database: ", err)
	}

	// Repositories
	userRepo := repository.NewUserRepo(db)
	refreshTokenRepo := repository.NewRefreshTokenRepo(db)
	roleRepo := repository.NewRoleRepo(db)
	authzRepo := repository.NewAuthorizationRepository(db)
	restaurantRepo := repository.NewRestaurantRepository(db)
	menuRepo := repository.NewMenuRepository(db)
	cartRepo := repository.NewCartRepository(db)
	orderRepo := repository.NewOrderRepository(db)

	// Services
	authSvc := service.NewAuthService(userRepo, refreshTokenRepo, roleRepo)
	authzSvc := service.NewAuthorizationService(authzRepo)
	restaurantSvc := service.NewRestaurantService(restaurantRepo)
	menuSvc := service.NewMenuService(restaurantRepo, menuRepo)
	cartSvc := service.NewCartService(cartRepo, menuRepo, restaurantRepo, orderRepo)
	orderSvc := service.NewOrderService(orderRepo, menuRepo, restaurantRepo)
	deliverySvc := service.NewDeliveryService(orderRepo)

	// Controllers
	authCtrl := controller.NewAuthController(authSvc)
	restaurantCtrl := controller.NewRestaurantController(restaurantSvc, authzSvc)
	menuCtrl := controller.NewMenuController(menuSvc, authzSvc)
	cartCtrl := controller.NewCartController(cartSvc, authzSvc)
	orderCtrl := controller.NewOrderController(orderSvc, authzSvc)
	deliveryCtrl := controller.NewDeliveryController(deliverySvc, authzSvc)

	router := gin.Default()
	router.Use(middleware.CORS())

	healthHandler := func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	}
	router.GET("/", healthHandler)
	router.HEAD("/", healthHandler)
	router.GET("/health", healthHandler)

	api := router.Group("/api")
	route.RegisterAuthRouter(api, authCtrl)
	route.RegisterRestaurantRoutes(api, restaurantCtrl, authzSvc)
	route.RegisterMenuRoutes(api, menuCtrl)
	route.RegisterCartRoutes(api, cartCtrl, authzSvc)
	route.RegisterOrderRoutes(api, orderCtrl, authzSvc)
	route.RegisterDeliveryRoutes(api, deliveryCtrl, authzSvc)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("Starting server on :%s", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatal("Failed to start server: ", err)
	}
}

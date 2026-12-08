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

	userRepo := repository.NewUserRepo(db)
	refreshTokenRepo := repository.NewRefreshTokenRepo(db)
	roleRepo := repository.NewRoleRepo(db)
	authzRepo := repository.NewAuthorizationRepository(db)
	restaurantRepo := repository.NewRestaurantRepository(db)
	menuRepo := repository.NewMenuRepository(db)
	cartRepo := repository.NewCartRepository(db)
	orderRepo := repository.NewOrderRepository(db)

	authSvc := service.NewAuthService(userRepo, refreshTokenRepo, roleRepo)
	authzSvc := service.NewAuthorizationService(authzRepo)

	// Image upload is optional: without the Cloudinary env vars
	// the server still starts, and image endpoints answer 503.
	uploader, err := service.NewCloudinaryUploaderFromEnv()
	if err != nil {
		log.Printf("WARNING: image upload disabled: %v", err)
	} else {
		log.Println("Cloudinary image upload enabled")
	}
	restaurantSvc := service.NewRestaurantService(restaurantRepo, uploader)
	menuSvc := service.NewMenuService(restaurantRepo, menuRepo, uploader)
	cartSvc := service.NewCartService(cartRepo, menuRepo, restaurantRepo, orderRepo)
	orderSvc := service.NewOrderService(orderRepo, menuRepo, restaurantRepo)
	deliverySvc := service.NewDeliveryService(orderRepo)
	driverSvc := service.NewDriverService(userRepo)

	authCtrl := controller.NewAuthController(authSvc)
	restaurantCtrl := controller.NewRestaurantController(restaurantSvc, authzSvc)
	menuCtrl := controller.NewMenuController(menuSvc, authzSvc)
	cartCtrl := controller.NewCartController(cartSvc, authzSvc)
	orderCtrl := controller.NewOrderController(orderSvc, authzSvc)
	deliveryCtrl := controller.NewDeliveryController(deliverySvc, authzSvc)
	driverCtrl := controller.NewDriverController(driverSvc, authzSvc)

	router := gin.Default()
	router.Use(middleware.CORS())

	healthHandler := func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	}
	router.GET("/", healthHandler)
	router.HEAD("/", healthHandler)
	router.GET("/health", healthHandler)

	api := router.Group("/api")
	route.RegisterAuthRouter(api, authCtrl, authzSvc)
	route.RegisterRestaurantRoutes(api, restaurantCtrl, authzSvc)
	route.RegisterMenuRoutes(api, menuCtrl)
	route.RegisterCartRoutes(api, cartCtrl, authzSvc)
	route.RegisterOrderRoutes(api, orderCtrl, authzSvc)
	route.RegisterDeliveryRoutes(api, deliveryCtrl, authzSvc)
	route.RegisterDriverRoutes(api, driverCtrl, authzSvc)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("Starting server on :%s", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatal("Failed to start server: ", err)
	}
}

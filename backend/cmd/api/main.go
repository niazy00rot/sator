package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/joho/godotenv"
	"gorm.io/gorm"

	"sator.local/backend/internal/config/database"
	"sator.local/backend/internal/controller"
	"sator.local/backend/internal/middleware"
	"sator.local/backend/internal/repository"
	"sator.local/backend/internal/route"
	"sator.local/backend/internal/service"
)

func main() {
	// Load .env first so JWT_SECRET (and the DB settings below) can live
	// there. Shell variables still win: godotenv never overwrites
	// variables that are already set.
	_ = godotenv.Load(".env")

	// Fail fast when JWT_SECRET is missing: without it every auth request
	// 500s. A short secret only gets a loud warning and the server still
	// starts: the secret's length on Render is unknown, and refusing to boot
	// there would take the production API down. Rotate it to 32+ random
	// characters when possible.
	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		log.Fatal("JWT_SECRET environment variable is required")
	}
	if len(jwtSecret) < 32 {
		log.Printf("WARNING: JWT_SECRET is shorter than 32 characters; HS256 tokens are easier to brute-force offline. Set a 32+ character random secret.")
	}

	db, err := database.ConnectDatabase()
	if err != nil {
		log.Fatal("Failed to connect to the database: ", err)
	}
	if err := database.NormalizeOrderStatuses(db); err != nil {
		log.Fatal("Failed to normalize order statuses: ", err)
	}

	userRepo := repository.NewUserRepo(db)
	refreshTokenRepo := repository.NewRefreshTokenRepo(db)
	passwordResetRepo := repository.NewPasswordResetRepo(db)
	roleRepo := repository.NewRoleRepo(db)
	authzRepo := repository.NewAuthorizationRepository(db)
	restaurantRepo := repository.NewRestaurantRepository(db)
	menuRepo := repository.NewMenuRepository(db)
	cartRepo := repository.NewCartRepository(db)
	orderRepo := repository.NewOrderRepository(db)

	authSvc := service.NewAuthService(userRepo, refreshTokenRepo, passwordResetRepo, roleRepo)
	authzSvc := service.NewAuthorizationService(authzRepo)

	// Used by the auth middleware: every authenticated request re-checks
	// that the token's user still exists and is active.
	userLoader := func(ctx context.Context, id uuid.UUID) (bool, bool, error) {
		user, err := userRepo.FindByID(ctx, id)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return false, false, nil
			}
			return false, false, err
		}
		return user.IsActive, true, nil
	}

	// Purge refresh tokens that can never be used again: once at startup,
	// then every hour in the background.
	purgeRefreshTokens := func() {
		deleted, err := authSvc.PurgeExpiredRefreshTokens(context.Background())
		if err != nil {
			log.Printf("WARNING: failed to purge expired refresh tokens: %v", err)
			return
		}
		if deleted > 0 {
			log.Printf("Purged %d expired refresh tokens", deleted)
		}
	}
	purgeRefreshTokens()
	go func() {
		for range time.Tick(time.Hour) {
			purgeRefreshTokens()
		}
	}()

	// Image upload is optional: without the Cloudinary env vars
	// the server still starts, and image endpoints answer 503.
	uploader, err := service.NewCloudinaryUploaderFromEnv()
	if err != nil {
		log.Printf("WARNING: image upload disabled: %v", err)
	} else {
		log.Println("Cloudinary image upload enabled")
	}
	restaurantSvc := service.NewRestaurantService(restaurantRepo, uploader, userRepo, roleRepo)
	menuSvc := service.NewMenuService(restaurantRepo, menuRepo, uploader)
	cartSvc := service.NewCartService(cartRepo, menuRepo, restaurantRepo, orderRepo)
	orderSvc := service.NewOrderService(orderRepo, menuRepo, restaurantRepo)
	deliverySvc := service.NewDeliveryService(orderRepo, restaurantRepo)
	driverSvc := service.NewDriverService(userRepo)

	authCtrl := controller.NewAuthController(authSvc)
	restaurantCtrl := controller.NewRestaurantController(restaurantSvc, authzSvc)
	adminSvc := service.NewAdminService(userRepo, roleRepo)
	adminCtrl := controller.NewAdminController(adminSvc, authzSvc)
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
	route.RegisterAuthRouter(api, authCtrl, authzSvc, userLoader)
	route.RegisterAdminRoutes(api, adminCtrl, authzSvc, userLoader)
	route.RegisterRestaurantRoutes(api, restaurantCtrl, authzSvc, userLoader)
	route.RegisterMenuRoutes(api, menuCtrl, authzSvc, userLoader)
	route.RegisterCartRoutes(api, cartCtrl, authzSvc, userLoader)
	route.RegisterOrderRoutes(api, orderCtrl, authzSvc, userLoader)
	route.RegisterDeliveryRoutes(api, deliveryCtrl, authzSvc, userLoader)
	route.RegisterDriverRoutes(api, driverCtrl, authzSvc, userLoader)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	log.Printf("Starting server on :%s", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatal("Failed to start server: ", err)
	}
}

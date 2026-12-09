package main

import (
	"log"
	"os"

	"github.com/joho/godotenv"
	"sator.local/backend/internal/config/database"
)

func main() {
	_ = godotenv.Load(".env")

	if os.Getenv("ALLOW_RESTAURANT_MIGRATION") != "1" {
		log.Fatal("Refusing to migrate restaurant data: set ALLOW_RESTAURANT_MIGRATION=1 to confirm.")
	}

	db, err := database.ConnectDatabase()
	if err != nil {
		log.Fatalf("Database connection failed: %v", err)
	}

	if err := database.MigrateRestaurantSchema(db); err != nil {
		log.Fatalf("Restaurant migration failed: %v", err)
	}
	log.Println("Restaurant migration completed successfully")
}

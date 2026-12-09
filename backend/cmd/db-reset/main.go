package main

import (
	"log"
	"os"

	"github.com/joho/godotenv"
	"sator.local/backend/internal/config/database"
)

func main() {
	_ = godotenv.Load(".env")

	if os.Getenv("ALLOW_DB_RESET") != "1" {
		log.Fatal("Refusing to reset the database: set ALLOW_DB_RESET=1 to confirm. " +
			"This drops ALL tables and re-seeds default data.")
	}

	db, err := database.ConnectDatabase()
	if err != nil {
		log.Fatalf("Database connection failed: %v", err)
	}

	log.Println("Database connected successfully")

	if err := database.Migrate(db); err != nil {
		log.Fatalf("Database reset failed: %v", err)
	}

	log.Println("Database reset completed successfully")
	log.Println("Database recreated with one admin account")
}

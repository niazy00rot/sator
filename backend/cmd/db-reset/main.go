
package main

import (
	"log"

	"sator.local/backend/internal/config/database"
)

func main() {
	db, err := database.ConnectDatabase()
	if err != nil {
		log.Fatalf("Database connection failed: %v", err)
	}

	log.Println("Database connected successfully")

	if err := database.Migrate(db); err != nil {
		log.Fatalf("Database reset failed: %v", err)
	}

	log.Println("Database reset completed successfully")
	log.Println("All tables migrated and default data seeded")
}

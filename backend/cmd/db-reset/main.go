
package main

import (
	"log"
	"os"

	"sator.local/backend/internal/config/database"
)

func main() {
	// db-reset drops every table and re-seeds the database. It must never
	// run by accident against production, so it refuses unless the operator
	// explicitly opts in with ALLOW_DB_RESET=1.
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
	log.Println("All tables migrated and default data seeded")
}

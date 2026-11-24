package main

import (
	"log"

	"sator.local/backend/internal/config/database"
)

func main() {
	db, err := database.ConnectDatabase()
	if err != nil {
		log.Fatal("connect to database: ", err)
	}

	if err := database.Seed(db); err != nil {
		log.Fatal("seed database: ", err)
	}

	log.Println("Database seeded successfully")
}

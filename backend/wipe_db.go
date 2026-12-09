package main

import (
	"bufio"
	"fmt"
	"log"
	"net/mail"
	"os"
	"strings"
	"unicode/utf8"

	"github.com/joho/godotenv"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"sator.local/backend/internal/config/database"
	"sator.local/backend/internal/models"
)

type adminCredentials struct {
	name         string
	email        string
	passwordHash string
}

func wipeDBMain() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	_ = godotenv.Load(".env")

	if os.Getenv("ALLOW_DB_RESET") != "1" {
		return fmt.Errorf("refusing to reset database: set ALLOW_DB_RESET=1 to confirm")
	}

	admin, err := loadAdminCredentials()
	if err != nil {
		return err
	}

	db, err := database.ConnectDatabase()
	if err != nil {
		return fmt.Errorf("connect to database: %w", err)
	}

	var databaseName string
	if err := db.Raw("SELECT current_database()").Scan(&databaseName).Error; err != nil {
		return fmt.Errorf("get current database name: %w", err)
	}

	fmt.Printf("This permanently deletes all tables and data in database %q.\nType the database name to continue: ", databaseName)
	scanner := bufio.NewScanner(os.Stdin)
	if !scanner.Scan() {
		return fmt.Errorf("database reset confirmation was not provided")
	}
	if err := scanner.Err(); err != nil {
		return fmt.Errorf("read database reset confirmation: %w", err)
	}
	if strings.TrimSpace(scanner.Text()) != databaseName {
		return fmt.Errorf("database name did not match; nothing was changed")
	}

	if err := db.Transaction(func(tx *gorm.DB) error {
		if err := database.Migrate(tx); err != nil {
			return fmt.Errorf("recreate database schema: %w", err)
		}

		for _, query := range []string{
			"DELETE FROM order_items",
			"DELETE FROM deliveries",
			"DELETE FROM orders",
			"DELETE FROM cart_items",
			"DELETE FROM carts",
			"DELETE FROM products",
			"DELETE FROM categories",
			"DELETE FROM restaurant_category_links",
			"DELETE FROM restaurants",
			"DELETE FROM restaurant_categories",
			"DELETE FROM refresh_tokens",
			"DELETE FROM password_resets",
			"DELETE FROM user_auth_providers",
			"DELETE FROM users WHERE role_id <> (SELECT id FROM roles WHERE name = 'admin')",
		} {
			if err := tx.Exec(query).Error; err != nil {
				return fmt.Errorf("clear seeded data (%s): %w", query, err)
			}
		}

		categories := []models.RestaurantCategory{
			{Name: "burgers"},
			{Name: "pizza"},
			{Name: "pasta"},
			{Name: "grills"},
			{Name: "seafood"},
			{Name: "desserts"},
		}
		if err := tx.Create(&categories).Error; err != nil {
			return fmt.Errorf("restore restaurant categories: %w", err)
		}

		var adminRole models.Role
		if err := tx.Where("name = ?", "admin").First(&adminRole).Error; err != nil {
			return fmt.Errorf("find admin role: %w", err)
		}
		var adminUser models.User
		if err := tx.Where("role_id = ?", adminRole.ID).First(&adminUser).Error; err != nil {
			return fmt.Errorf("find seeded admin account: %w", err)
		}
		if err := tx.Model(&adminUser).Updates(map[string]interface{}{
			"name":          admin.name,
			"email":         admin.email,
			"password_hash": admin.passwordHash,
			"role_id":       adminRole.ID,
			"is_active":     true,
			"phone":         nil,
		}).Error; err != nil {
			return fmt.Errorf("save new admin account: %w", err)
		}

		return nil
	}); err != nil {
		return fmt.Errorf("database reset failed: %w", err)
	}

	log.Printf("Database %q reset successfully; created one admin account for %s", databaseName, admin.email)
	return nil
}

func loadAdminCredentials() (adminCredentials, error) {
	name := strings.TrimSpace(os.Getenv("ADMIN_NAME"))
	if name == "" || utf8.RuneCountInString(name) > 150 {
		return adminCredentials{}, fmt.Errorf("ADMIN_NAME must be between 1 and 150 characters")
	}

	email := strings.ToLower(strings.TrimSpace(os.Getenv("ADMIN_EMAIL")))
	parsedEmail, err := mail.ParseAddress(email)
	if err != nil || parsedEmail.Address != email || len(email) > 255 {
		return adminCredentials{}, fmt.Errorf("ADMIN_EMAIL must be a valid email address")
	}

	password := os.Getenv("ADMIN_PASSWORD")
	if length := len([]byte(password)); length < 8 || length > 72 {
		return adminCredentials{}, fmt.Errorf("ADMIN_PASSWORD must be between 8 and 72 bytes")
	}
	passwordHash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return adminCredentials{}, fmt.Errorf("hash admin password: %w", err)
	}

	return adminCredentials{
		name:         name,
		email:        email,
		passwordHash: string(passwordHash),
	}, nil
}

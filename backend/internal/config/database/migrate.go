package database

import (
    "fmt"

    "gorm.io/gorm"

    "sator.local/backend/internal/models"
)

func Migrate(db *gorm.DB) error {
    return db.Transaction(func(tx *gorm.DB) error {

        // 1. Get existing tables.
        tables, err := tx.Migrator().GetTables()
        if err != nil {
            return fmt.Errorf("failed to get tables: %w", err)
        }

        // 2. Drop existing tables.
        if len(tables) > 0 {
            tableArgs := make([]interface{}, len(tables))

            for i, table := range tables {
                tableArgs[i] = table
            }

            if err := tx.Migrator().DropTable(tableArgs...); err != nil {
                return fmt.Errorf("failed to drop tables: %w", err)
            }
        }

        // 3. Create all models.
        if err := tx.AutoMigrate(
            &models.User{},
            &models.RefreshToken{},
            &models.UserAuthProvider{},

            &models.Role{},
            &models.Permission{},
            &models.RolePermission{},

            &models.RestaurantCategory{},
            &models.Restaurant{},

            &models.Category{},
            &models.Product{},

            &models.Cart{},
            &models.CartItem{},
            &models.Order{},
            &models.OrderItem{},
            &models.Delivery{},
        ); err != nil {
            return fmt.Errorf("migration failed: %w", err)
        }

        // 4. Seed default data.
        if err := Seed(tx); err != nil {
            return fmt.Errorf("seeding failed: %w", err)
        }

        return nil
    })
}

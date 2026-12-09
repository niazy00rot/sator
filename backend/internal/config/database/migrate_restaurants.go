package database

import (
	"fmt"

	"sator.local/backend/internal/models"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var fixedRestaurantCategories = []string{
	"burgers",
	"pizza",
	"paste",
	"grills",
	"seafood",
	"desserts",
}

var legacyRestaurantCategoryNames = []struct {
	oldName string
	newName string
}{
	{oldName: "burger", newName: "burgers"},
	{oldName: "pasta", newName: "paste"},
}

func EnsureRestaurantSchema(db *gorm.DB) error {
	return db.Transaction(func(tx *gorm.DB) error {
		if err := ensureRestaurantLocationColumn(tx); err != nil {
			return err
		}
		if err := ensureFixedRestaurantCategories(tx); err != nil {
			return err
		}
		if err := migrateProductCategoriesToRestaurantCategories(tx); err != nil {
			return err
		}
		for _, column := range []string{"is_open", "commission_rate", "status"} {
			if tx.Migrator().HasColumn("restaurants", column) {
				if err := tx.Migrator().DropColumn("restaurants", column); err != nil {
					return fmt.Errorf("remove restaurant %s column: %w", column, err)
				}
			}
		}
		return nil
	})
}

func ensureRestaurantLocationColumn(tx *gorm.DB) error {
	if !tx.Migrator().HasTable(&models.Restaurant{}) {
		return fmt.Errorf("restaurants table does not exist")
	}
	if !tx.Migrator().HasColumn(&models.Restaurant{}, "Location") {
		if err := tx.Migrator().AddColumn(&models.Restaurant{}, "Location"); err != nil {
			return fmt.Errorf("add restaurant location: %w", err)
		}
	}
	if err := tx.Exec(`
		UPDATE restaurants
		SET location = CONCAT_WS(', ', NULLIF(area, ''), NULLIF(street, ''))
		WHERE location = ''
	`).Error; err != nil {
		return fmt.Errorf("copy existing restaurant addresses: %w", err)
	}
	return nil
}

func ensureFixedRestaurantCategories(tx *gorm.DB) error {
	if !tx.Migrator().HasTable(&models.RestaurantCategory{}) || !tx.Migrator().HasTable("restaurant_category_links") {
		return fmt.Errorf("restaurant category tables do not exist")
	}

	for _, name := range fixedRestaurantCategories {
		category := models.RestaurantCategory{Name: name}
		if err := tx.Clauses(clause.OnConflict{DoNothing: true}).Create(&category).Error; err != nil {
			return fmt.Errorf("ensure restaurant category %q: %w", name, err)
		}
	}
	for _, alias := range legacyRestaurantCategoryNames {
		if err := tx.Exec(`
			INSERT INTO restaurant_category_links (restaurant_id, restaurant_category_id)
			SELECT links.restaurant_id, current_category.id
			FROM restaurant_category_links AS links
			JOIN restaurant_categories AS legacy_category
				ON legacy_category.id = links.restaurant_category_id
			JOIN restaurant_categories AS current_category
				ON current_category.name = ?
			WHERE LOWER(legacy_category.name) = ?
			ON CONFLICT DO NOTHING
		`, alias.newName, alias.oldName).Error; err != nil {
			return fmt.Errorf("move restaurant links from %q to %q: %w", alias.oldName, alias.newName, err)
		}
	}
	legacyCategoryIDs := tx.Model(&models.RestaurantCategory{}).
		Select("id").
		Where("name NOT IN ?", fixedRestaurantCategories)
	if err := tx.Exec(
		"DELETE FROM restaurant_category_links WHERE restaurant_category_id IN (?)",
		legacyCategoryIDs,
	).Error; err != nil {
		return fmt.Errorf("remove restaurant links to unsupported categories: %w", err)
	}
	if err := tx.Where("name NOT IN ?", fixedRestaurantCategories).Delete(&models.RestaurantCategory{}).Error; err != nil {
		return fmt.Errorf("remove unsupported restaurant categories: %w", err)
	}
	return nil
}

func migrateProductCategoriesToRestaurantCategories(tx *gorm.DB) error {
	if !tx.Migrator().HasTable(&models.Product{}) {
		return nil
	}
	if tx.Migrator().HasConstraint(&models.Product{}, "Category") {
		if err := tx.Migrator().DropConstraint(&models.Product{}, "Category"); err != nil {
			return fmt.Errorf("remove old product category constraint: %w", err)
		}
	}

	if err := tx.Exec(`
		UPDATE products AS product
		SET category_id = assigned.restaurant_category_id
		FROM (
			SELECT DISTINCT ON (restaurant_id)
				restaurant_id, restaurant_category_id
			FROM restaurant_category_links
			ORDER BY restaurant_id, restaurant_category_id
		) AS assigned
		WHERE assigned.restaurant_id = product.restaurant_id
			AND NOT EXISTS (
				SELECT 1
				FROM restaurant_category_links AS link
				WHERE link.restaurant_id = product.restaurant_id
					AND link.restaurant_category_id = product.category_id
			)
	`).Error; err != nil {
		return fmt.Errorf("assign existing products to restaurant categories: %w", err)
	}

	var unassigned int64
	if err := tx.Unscoped().Model(&models.Product{}).
		Where(`NOT EXISTS (
			SELECT 1 FROM restaurant_category_links AS link
			WHERE link.restaurant_id = products.restaurant_id
				AND link.restaurant_category_id = products.category_id
		)`).
		Count(&unassigned).Error; err != nil {
		return fmt.Errorf("check product restaurant categories: %w", err)
	}
	if unassigned > 0 {
		return fmt.Errorf(
			"cannot migrate %d product(s): their restaurant has no assigned restaurant category",
			unassigned,
		)
	}

	if !tx.Migrator().HasConstraint(&models.Product{}, "Category") {
		if err := tx.Migrator().CreateConstraint(&models.Product{}, "Category"); err != nil {
			return fmt.Errorf("add restaurant category constraint to products: %w", err)
		}
	}
	return nil
}

func MigrateRestaurantSchema(db *gorm.DB) error {
	return db.Transaction(func(tx *gorm.DB) error {
		if !tx.Migrator().HasTable(&models.Restaurant{}) {
			return fmt.Errorf("restaurants table does not exist")
		}
		if err := ensureFixedRestaurantCategories(tx); err != nil {
			return err
		}
		if err := migrateProductCategoriesToRestaurantCategories(tx); err != nil {
			return err
		}

		if err := ensureRestaurantLocationColumn(tx); err != nil {
			return err
		}

		var duplicateOwners int64
		if err := tx.Raw(`
			SELECT COUNT(*)
			FROM (
				SELECT owner_id
				FROM restaurants
				WHERE deleted_at IS NULL
				GROUP BY owner_id
				HAVING COUNT(*) > 1
			) AS duplicate_restaurant_owners
		`).Scan(&duplicateOwners).Error; err != nil {
			return fmt.Errorf("check restaurant ownership: %w", err)
		}
		if duplicateOwners > 0 {
			return fmt.Errorf("cannot enforce one restaurant per account: %d account(s) own multiple active restaurants", duplicateOwners)
		}

		if !tx.Migrator().HasIndex(&models.Restaurant{}, "idx_restaurants_active_owner") {
			if err := tx.Migrator().CreateIndex(&models.Restaurant{}, "OwnerID"); err != nil {
				return fmt.Errorf("enforce one restaurant per account: %w", err)
			}
		}
		if tx.Migrator().HasColumn(&models.Restaurant{}, "Status") {
			if err := tx.Migrator().DropColumn(&models.Restaurant{}, "Status"); err != nil {
				return fmt.Errorf("remove restaurant status: %w", err)
			}
		}
		return nil
	})
}

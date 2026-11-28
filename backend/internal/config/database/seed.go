package database

import (
	"fmt"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"

	"sator.local/backend/internal/models"
)

const defaultSeedPassword = "SatorTest123!"

// Seed inserts all default data into the database.
// It runs inside a transaction, so partial seed data is rolled back on error.
func Seed(db *gorm.DB) error {
	return db.Transaction(func(tx *gorm.DB) error {
		roleMap, err := seedAuthorization(tx)
		if err != nil {
			return err
		}

		userMap, err := seedUsers(tx, roleMap)
		if err != nil {
			return err
		}

		if err := seedRestaurants(tx, userMap); err != nil {
			return err
		}

		return nil
	})
}

// ======================================================
// AUTHORIZATION SEED
// ======================================================

func seedAuthorization(tx *gorm.DB) (map[string]models.Role, error) {
	roles := []models.Role{
		{
			Name:        "customer",
			Description: "Customer who can browse restaurants and place orders",
		},
		{
			Name:        "restaurant_owner",
			Description: "Restaurant owner who manages restaurants and menus",
		},
		{
			Name:        "delivery_man",
			Description: "Delivery man responsible for assigned deliveries",
		},
		{
			Name:        "admin",
			Description: "Administrator with full system access",
		},
	}

	roleMap := make(map[string]models.Role)

	for _, role := range roles {
		if err := tx.Create(&role).Error; err != nil {
			return nil, fmt.Errorf("create role %s: %w", role.Name, err)
		}

		roleMap[role.Name] = role
	}

	permissions := []models.Permission{
		// Profile
		{Name: "profile.read", Description: "View personal profile"},
		{Name: "profile.update", Description: "Update personal profile"},

		// Restaurant
		{Name: "restaurant.read", Description: "View restaurants"},
		{Name: "restaurant.create", Description: "Create restaurants"},
		{Name: "restaurant.update_own", Description: "Update own restaurant"},
		{Name: "restaurant.delete_own", Description: "Delete own restaurant"},
		{Name: "restaurant.update_status_own", Description: "Open or close own restaurant"},

		// Restaurant Categories
		{Name: "restaurant_category.read", Description: "View restaurant categories"},
		{Name: "restaurant_category.manage", Description: "Manage restaurant categories"},

		// Menu Categories
		{Name: "menu_category.read", Description: "View menu categories"},
		{Name: "menu_category.create", Description: "Create menu categories"},
		{Name: "menu_category.update", Description: "Update menu categories"},
		{Name: "menu_category.delete", Description: "Delete menu categories"},

		// Products
		{Name: "product.read", Description: "View products"},
		{Name: "product.create", Description: "Create products"},
		{Name: "product.update", Description: "Update products"},
		{Name: "product.delete", Description: "Delete products"},
		{Name: "product.update_availability", Description: "Change product availability"},

		// Orders - Customer
		{Name: "order.create", Description: "Create orders"},
		{Name: "order.read_own", Description: "View personal orders"},
		{Name: "order.cancel_own", Description: "Cancel personal orders"},

		// Orders - Restaurant
		{Name: "order.read_restaurant", Description: "View own restaurant orders"},
		{Name: "order.update_restaurant", Description: "Update own restaurant orders"},

		// Orders - Delivery
		{Name: "order.read_assigned", Description: "View assigned delivery orders"},
		{Name: "order.update_delivery", Description: "Update delivery order status"},

		// Delivery
		{Name: "delivery.read_assigned", Description: "View assigned deliveries"},
		{Name: "delivery.update_status", Description: "Update delivery status"},
		{Name: "delivery.update_location", Description: "Update delivery location"},

		// Admin - Users
		{Name: "admin.user.read", Description: "View all users"},
		{Name: "admin.user.update", Description: "Update users"},
		{Name: "admin.user.deactivate", Description: "Activate or deactivate users"},

		// Admin - Restaurants
		{Name: "admin.restaurant.read", Description: "View all restaurants"},
		{Name: "admin.restaurant.approve", Description: "Approve restaurants"},
		{Name: "admin.restaurant.reject", Description: "Reject restaurants"},
		{Name: "admin.restaurant.update", Description: "Update any restaurant"},
		{Name: "admin.restaurant.delete", Description: "Delete any restaurant"},

		// Admin - Orders
		{Name: "admin.order.read", Description: "View all orders"},
		{Name: "admin.order.update", Description: "Update any order"},

		// Admin - Delivery
		{Name: "admin.delivery.manage", Description: "Manage delivery assignments and drivers"},

		// Admin - Authorization
		{Name: "admin.role.manage", Description: "Manage roles"},
		{Name: "admin.permission.manage", Description: "Manage permissions"},

		// Admin - Dashboard
		{Name: "admin.dashboard.read", Description: "View admin dashboard"},
	}

	permissionMap := make(map[string]models.Permission)

	for _, permission := range permissions {
		if err := tx.Create(&permission).Error; err != nil {
			return nil, fmt.Errorf(
				"create permission %s: %w",
				permission.Name,
				err,
			)
		}

		permissionMap[permission.Name] = permission
	}

	rolePermissions := map[string][]string{
		// CUSTOMER
		"customer": {
			"profile.read",
			"profile.update",
			"restaurant.read",
			"restaurant_category.read",
			"menu_category.read",
			"product.read",
			"order.create",
			"order.read_own",
			"order.cancel_own",
		},

		// RESTAURANT OWNER
		"restaurant_owner": {
			"profile.read",
			"profile.update",
			"restaurant.read",
			"restaurant.create",
			"restaurant.update_own",
			"restaurant.update_status_own",
			"restaurant_category.read",
			"menu_category.read",
			"menu_category.create",
			"menu_category.update",
			"menu_category.delete",
			"product.read",
			"product.create",
			"product.update",
			"product.delete",
			"product.update_availability",
			"order.read_restaurant",
			"order.update_restaurant",
		},

		// DELIVERY MAN
		"delivery_man": {
			"profile.read",
			"profile.update",
			"order.read_assigned",
			"order.update_delivery",
			"delivery.read_assigned",
			"delivery.update_status",
			"delivery.update_location",
		},
	}

	// ADMIN receives all permissions.
	adminPermissions := make([]string, 0, len(permissionMap))

	for permissionName := range permissionMap {
		adminPermissions = append(adminPermissions, permissionName)
	}

	rolePermissions["admin"] = adminPermissions

	// Create role-permission relationships.
	for roleName, permissionNames := range rolePermissions {
		role, exists := roleMap[roleName]
		if !exists {
			return nil, fmt.Errorf("role %s does not exist", roleName)
		}

		for _, permissionName := range permissionNames {
			permission, exists := permissionMap[permissionName]
			if !exists {
				return nil, fmt.Errorf(
					"permission %s does not exist",
					permissionName,
				)
			}

			relation := models.RolePermission{
				RoleID:       role.ID,
				PermissionID: permission.ID,
			}

			if err := tx.Create(&relation).Error; err != nil {
				return nil, fmt.Errorf(
					"assign permission %s to %s: %w",
					permissionName,
					roleName,
					err,
				)
			}
		}
	}

	return roleMap, nil
}

// ======================================================
// USERS SEED
// ======================================================

func seedUsers(
	tx *gorm.DB,
	roleMap map[string]models.Role,
) (map[string]models.User, error) {
	passwordHash, err := bcrypt.GenerateFromPassword(
		[]byte(defaultSeedPassword),
		bcrypt.DefaultCost,
	)
	if err != nil {
		return nil, fmt.Errorf("hash default password: %w", err)
	}

	type userSeed struct {
		Name  string
		Email string
		Phone string
		Role  string
	}

	users := []userSeed{
		{"Sator Admin", "admin@sator.local", "+15550001001", "admin"},

		{"Sator Driver 1", "driver1@sator.local", "+15550001002", "delivery_man"},
		{"Sator Driver 2", "driver2@sator.local", "+15550001003", "delivery_man"},
		{"Sator Driver 3", "driver3@sator.local", "+15550001004", "delivery_man"},

		{"Sator Restaurant 1", "restaurant1@sator.local", "+15550001005", "restaurant_owner"},
		{"Sator Restaurant 2", "restaurant2@sator.local", "+15550001006", "restaurant_owner"},

		{"Sator Customer 1", "customer1@sator.local", "+15550001007", "customer"},
		{"Sator Customer 2", "customer2@sator.local", "+15550001008", "customer"},
		{"Sator Customer 3", "customer3@sator.local", "+15550001009", "customer"},
	}

	userMap := make(map[string]models.User)

	for _, seed := range users {
		role, exists := roleMap[seed.Role]
		if !exists {
			return nil, fmt.Errorf("role %s does not exist", seed.Role)
		}

		user := models.User{
			Name:         seed.Name,
			Email:        seed.Email,
			Phone:        seed.Phone,
			PasswordHash: string(passwordHash),
			RoleID:       role.ID,
			IsVerified:   true,
			IsActive:     true,
		}

		if err := tx.Create(&user).Error; err != nil {
			return nil, fmt.Errorf(
				"create user %s: %w",
				seed.Email,
				err,
			)
		}

		userMap[seed.Email] = user
	}

	return userMap, nil
}

// ======================================================
// RESTAURANTS SEED
// ======================================================

func seedRestaurants(
	tx *gorm.DB,
	userMap map[string]models.User,
) error {
	owner1, exists := userMap["restaurant1@sator.local"]
	if !exists {
		return fmt.Errorf("restaurant owner 1 not found")
	}

	owner2, exists := userMap["restaurant2@sator.local"]
	if !exists {
		return fmt.Errorf("restaurant owner 2 not found")
	}

	// Default restaurant categories.
	categoryNames := []string{
		"Pizza",
		"Pasta",
		"Burger",
		"Grills",
		"Seafood",
		"Desserts",
	}

	categoryMap := make(map[string]models.RestaurantCategory)

	for _, name := range categoryNames {
		category := models.RestaurantCategory{
			Name: name,
		}

		if err := tx.Create(&category).Error; err != nil {
			return fmt.Errorf(
				"create restaurant category %s: %w",
				name,
				err,
			)
		}

		categoryMap[name] = category
	}

	type restaurantSeed struct {
		Name        string
		Description string
		Phone       string
		OwnerID     uuid.UUID
		Street      string
		Categories  []string
	}

	restaurants := []restaurantSeed{
		{
			Name:        "Pizza House",
			Description: "Fresh Italian pizza and delicious pasta.",
			Phone:       "+201000000001",
			OwnerID:     owner1.ID,
			Street:      "Demo Street 1",
			Categories:  []string{"Pizza", "Pasta"},
		},
		{
			Name:        "Italian Corner",
			Description: "Authentic Italian food and homemade pasta.",
			Phone:       "+201000000002",
			OwnerID:     owner1.ID,
			Street:      "Demo Street 2",
			Categories:  []string{"Pasta", "Pizza"},
		},
		{
			Name:        "Burger Station",
			Description: "Fresh burgers and delicious sandwiches.",
			Phone:       "+201000000003",
			OwnerID:     owner1.ID,
			Street:      "Demo Street 3",
			Categories:  []string{"Burger"},
		},
		{
			Name:        "Grill Master",
			Description: "Traditional grilled meat and chicken.",
			Phone:       "+201000000004",
			OwnerID:     owner2.ID,
			Street:      "Demo Street 4",
			Categories:  []string{"Grills"},
		},
		{
			Name:        "Ocean Basket",
			Description: "Fresh seafood and delicious fish dishes.",
			Phone:       "+201000000005",
			OwnerID:     owner2.ID,
			Street:      "Demo Street 5",
			Categories:  []string{"Seafood"},
		},
		{
			Name:        "Sweet Heaven",
			Description: "Cakes, desserts and sweet treats.",
			Phone:       "+201000000006",
			OwnerID:     owner2.ID,
			Street:      "Demo Street 6",
			Categories:  []string{"Desserts"},
		},
	}

	for _, seed := range restaurants {
		description := seed.Description

		restaurant := models.Restaurant{
			OwnerID:        seed.OwnerID,
			Name:           seed.Name,
			Description:    &description,
			Phone:          seed.Phone,
			Status:         "approved",
			IsOpen:         true,
			CommissionRate: 10.00,
			City:           "Tanta",
			Area:           "City Center",
			Street:         seed.Street,
		}

		if err := tx.Create(&restaurant).Error; err != nil {
			return fmt.Errorf(
				"create restaurant %s: %w",
				seed.Name,
				err,
			)
		}

		// Attach restaurant categories.
		categories := make([]models.RestaurantCategory, 0)

		for _, categoryName := range seed.Categories {
			category, exists := categoryMap[categoryName]
			if !exists {
				return fmt.Errorf(
					"restaurant category %s not found",
					categoryName,
				)
			}

			categories = append(categories, category)
		}

		if len(categories) > 0 {
			if err := tx.Model(&restaurant).
				Association("RestaurantCategories").
				Append(&categories); err != nil {
				return fmt.Errorf(
					"attach categories to restaurant %s: %w",
					seed.Name,
					err,
				)
			}
		}
	}

	return nil
}

package database

import (
	"fmt"
	"time"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
)

const defaultSeedPassword = "SatorTest123!"

type seedProduct struct {
	name        string
	description string
	price       float64
	prepMinutes int
}

type seedCategory struct {
	name        string
	description string
	products    []seedProduct
}

type seedRestaurant struct {
	ownerEmail  string
	name        string
	description string
	phone       string
	email       string
	city        string
	area        string
	street      string
	building    string
	latitude    float64
	longitude   float64
	categories  []seedCategory
}

func strPtr(s string) *string       { return &s }
func floatPtr(f float64) *float64   { return &f }

func Seed(db *gorm.DB) error {
	passwordHash, err := bcrypt.GenerateFromPassword([]byte(defaultSeedPassword), bcrypt.DefaultCost)
	if err != nil {
		return fmt.Errorf("hash default seed password: %w", err)
	}

	err = db.Transaction(func(tx *gorm.DB) error {
		for _, legacyTable := range []string{"userroles", "user_roles"} {
			if err := tx.Migrator().DropTable(legacyTable); err != nil {
				return fmt.Errorf("drop legacy %s table: %w", legacyTable, err)
			}
		}

		// Drop children first, parents last.
		tablesToDrop := []interface{}{
			&models.Product{},
			&models.Category{},
			&models.Restaurant{},
			&models.RefreshToken{},
			&models.UserAuthProvider{},
			&models.RolePermission{},
			&models.User{},
			&models.Permission{},
			&models.Role{},
		}
		for _, table := range tablesToDrop {
			if err := tx.Migrator().DropTable(table); err != nil {
				return fmt.Errorf("drop table for %T: %w", table, err)
			}
		}

		// Create parents first, children last.
		if err := tx.AutoMigrate(
			&models.Role{},
			&models.Permission{},
			&models.User{},
			&models.RolePermission{},
			&models.RefreshToken{},
			&models.UserAuthProvider{},
			&models.Restaurant{},
			&models.Category{},
			&models.Product{},
		); err != nil {
			return fmt.Errorf("recreate application tables: %w", err)
		}

		// 1. Default Roles
		roles := []models.Role{
			{Name: "ADMIN"},
			{Name: "CUSTOMER"},
			{Name: "RESTAURANT_OWNER"},
			{Name: "DRIVER"},
		}

		for _, role := range roles {
			if err := tx.Where("name = ?", role.Name).
				FirstOrCreate(&role).Error; err != nil {
				return fmt.Errorf("seed role %q: %w", role.Name, err)
			}
		}

		// 2. Default Permissions
		permissions := []models.Permission{
			{Name: "users.read"},
			{Name: "users.manage"},

			{Name: "restaurants.create"},
			{Name: "restaurants.read"},
			{Name: "restaurants.update"},
			{Name: "restaurants.delete"},

			{Name: "orders.create"},
			{Name: "orders.read"},
			{Name: "orders.cancel"},
			{Name: "orders.manage"},

			{Name: "deliveries.read"},
			{Name: "deliveries.update_status"},

			{Name: "roles.manage"},
			{Name: "permissions.manage"},
		}

		for _, permission := range permissions {
			if err := tx.Where("name = ?", permission.Name).
				FirstOrCreate(&permission).Error; err != nil {
				return fmt.Errorf("seed permission %q: %w", permission.Name, err)
			}
		}

		// 3. Default Permissions for Each Role
		rolePermissions := map[string][]string{
			"ADMIN": {
				"users.read",
				"users.manage",
				"restaurants.create",
				"restaurants.read",
				"restaurants.update",
				"restaurants.delete",
				"orders.create",
				"orders.read",
				"orders.cancel",
				"orders.manage",
				"deliveries.read",
				"deliveries.update_status",
				"roles.manage",
				"permissions.manage",
			},
			"CUSTOMER": {
				"orders.create",
				"orders.read",
				"orders.cancel",
			},
			"RESTAURANT_OWNER": {
				"restaurants.read",
				"restaurants.update",
			},
			"DRIVER": {
				"deliveries.read",
				"deliveries.update_status",
			},
		}

		for roleName, permissionNames := range rolePermissions {
			var role models.Role
			if err := tx.Where("name = ?", roleName).
				First(&role).Error; err != nil {
				return fmt.Errorf("find role %q: %w", roleName, err)
			}
			for _, permissionName := range permissionNames {
				var permission models.Permission
				if err := tx.Where("name = ?", permissionName).
					First(&permission).Error; err != nil {
					return fmt.Errorf("find permission %q: %w", permissionName, err)
				}
				rolePermission := models.RolePermission{
					RoleID:       role.ID,
					PermissionID: permission.ID,
				}
				if err := tx.Where(
					"role_id = ? AND permission_id = ?",
					role.ID,
					permission.ID,
				).FirstOrCreate(&rolePermission).Error; err != nil {
					return fmt.Errorf("seed role permission %q for %q: %w", permissionName, roleName, err)
				}
			}
		}

		accounts := []struct {
			name  string
			email string
			phone string
			role  string
		}{
			{"Sator Admin", "admin@sator.local", "+15550001001", "ADMIN"},
			{"Sator Driver 1", "driver1@sator.local", "+15550001002", "DRIVER"},
			{"Sator Driver 2", "driver2@sator.local", "+15550001003", "DRIVER"},
			{"Sator Driver 3", "driver3@sator.local", "+15550001004", "DRIVER"},
			{"Sator Restaurant 1", "restaurant1@sator.local", "+15550001005", "RESTAURANT_OWNER"},
			{"Sator Restaurant 2", "restaurant2@sator.local", "+15550001006", "RESTAURANT_OWNER"},
			{"Sator Customer 1", "customer1@sator.local", "+15550001007", "CUSTOMER"},
			{"Sator Customer 2", "customer2@sator.local", "+15550001008", "CUSTOMER"},
			{"Sator Customer 3", "customer3@sator.local", "+15550001009", "CUSTOMER"},
		}

		usersByEmail := make(map[string]models.User, len(accounts))
		for _, account := range accounts {
			var role models.Role
			if err := tx.Where("name = ?", account.role).First(&role).Error; err != nil {
				return fmt.Errorf("find role %q for seed account %q: %w", account.role, account.email, err)
			}
			user := models.User{
				Name:         account.name,
				Email:        account.email,
				Phone:        account.phone,
				PasswordHash: string(passwordHash),
				Role_id:      role.ID,
				IsVerified:   true,
				IsActive:     true,
				CreatedAt:    time.Now(),
				UpdatedAt:    time.Now(),
			}
			if err := tx.Create(&user).Error; err != nil {
				return fmt.Errorf("create seed account %q: %w", account.email, err)
			}
			usersByEmail[account.email] = user
		}
		restaurants := []seedRestaurant{
			{
				ownerEmail:  "restaurant1@sator.local",
				name:        "Sator Burger House",
				description: "Fresh grilled burgers, crispy fries and cold drinks.",
				phone:       "+15550002001",
				email:       "burger@sator.local",
				city:        "Tanta",
				area:        "El Geish",
				street:      "El Geish Street",
				building:    "12",
				latitude:    30.7865,
				longitude:   31.0004,
				categories: []seedCategory{
					{
						name:        "Burgers",
						description: "Hand-pressed beef and chicken burgers",
						products: []seedProduct{
							{"Classic Beef Burger", "Beef patty, lettuce, tomato and house sauce", 95.00, 15},
							{"Cheese Burger", "Beef patty with double cheddar", 110.00, 15},
							{"Crispy Chicken Burger", "Fried chicken fillet with coleslaw", 100.00, 18},
						},
					},
					{
						name:        "Sides",
						description: "Perfect with any burger",
						products: []seedProduct{
							{"French Fries", "Golden crispy fries", 35.00, 8},
							{"Onion Rings", "Battered and fried onion rings", 40.00, 10},
						},
					},
					{
						name:        "Drinks",
						description: "Cold beverages",
						products: []seedProduct{
							{"Cola", "330ml can", 20.00, 1},
							{"Fresh Orange Juice", "Freshly squeezed", 45.00, 5},
						},
					},
				},
			},
			{
				ownerEmail:  "restaurant2@sator.local",
				name:        "Sator Pizza & Pasta",
				description: "Wood-fired pizzas and homemade pasta.",
				phone:       "+15550002002",
				email:       "pizza@sator.local",
				city:        "Tanta",
				area:        "El Bahr",
				street:      "El Bahr Street",
				building:    "5",
				latitude:    30.7918,
				longitude:   31.0020,
				categories: []seedCategory{
					{
						name:        "Pizza",
						description: "Baked fresh in a wood-fired oven",
						products: []seedProduct{
							{"Margherita Pizza", "Tomato sauce, mozzarella and basil", 120.00, 20},
							{"Pepperoni Pizza", "Mozzarella and spicy pepperoni", 140.00, 20},
							{"Veggie Pizza", "Peppers, olives, mushrooms and onions", 130.00, 20},
						},
					},
					{
						name:        "Pasta",
						description: "Served with garlic bread",
						products: []seedProduct{
							{"Spaghetti Bolognese", "Slow-cooked beef ragu", 110.00, 18},
							{"Chicken Alfredo", "Creamy parmesan sauce with grilled chicken", 125.00, 18},
						},
					},
					{
						name:        "Desserts",
						description: "Sweet endings",
						products: []seedProduct{
							{"Tiramisu", "Classic Italian coffee dessert", 65.00, 5},
							{"Chocolate Lava Cake", "Warm cake with molten center", 70.00, 10},
						},
					},
				},
			},
		}

		for _, sr := range restaurants {
			owner, ok := usersByEmail[sr.ownerEmail]
			if !ok {
				return fmt.Errorf("owner %q not found for restaurant %q", sr.ownerEmail, sr.name)
			}

			restaurant := models.Restaurant{
				OwnerID:        owner.ID,
				Name:           sr.name,
				Description:    strPtr(sr.description),
				Phone:          sr.phone,
				Email:          strPtr(sr.email),
				Status:         "approved",
				IsOpen:         true,
				CommissionRate: 10,
				City:           sr.city,
				Area:           sr.area,
				Street:         sr.street,
				BuildingNumber: strPtr(sr.building),
				Latitude:       floatPtr(sr.latitude),
				Longitude:      floatPtr(sr.longitude),
				CreatedAt:      time.Now(),
				UpdatedAt:      time.Now(),
			}
			if err := tx.Create(&restaurant).Error; err != nil {
				return fmt.Errorf("create seed restaurant %q: %w", sr.name, err)
			}

			for i, sc := range sr.categories {
				category := models.Category{
					RestaurantID: restaurant.ID,
					Name:         sc.name,
					Description:  strPtr(sc.description),
					SortOrder:    i + 1,
					IsActive:     true,
					CreatedAt:    time.Now(),
					UpdatedAt:    time.Now(),
				}
				if err := tx.Create(&category).Error; err != nil {
					return fmt.Errorf("create seed category %q for %q: %w", sc.name, sr.name, err)
				}

				for _, sp := range sc.products {
					product := models.Product{
						RestaurantID:           restaurant.ID,
						CategoryID:             category.ID,
						Name:                   sp.name,
						Description:            strPtr(sp.description),
						Price:                  sp.price,
						PreparationTimeMinutes: sp.prepMinutes,
						IsAvailable:            true,
						CreatedAt:              time.Now(),
						UpdatedAt:              time.Now(),
					}
					if err := tx.Create(&product).Error; err != nil {
						return fmt.Errorf("create seed product %q for %q: %w", sp.name, sr.name, err)
					}
				}
			}
		}

		return nil
	})
	if err != nil {
		return fmt.Errorf("reset and seed database: %w", err)
	}

	return nil
}
package database

import (
	"fmt"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"sator.local/backend/internal/models"
)

const defaultSeedPassword = "SatorTest123!"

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

		if err := seedOrders(tx, userMap); err != nil {
			return err
		}

		return nil
	})
}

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
		{Name: "profile.read", Description: "View personal profile"},
		{Name: "profile.update", Description: "Update personal profile"},

		{Name: "restaurant.read", Description: "View restaurants"},
		{Name: "restaurant.create", Description: "Create restaurants"},
		{Name: "restaurant.update_own", Description: "Update own restaurant"},
		{Name: "restaurant.delete_own", Description: "Delete own restaurant"},

		{Name: "restaurant_category.read", Description: "View restaurant categories"},

		{Name: "menu_category.read", Description: "View menu categories"},
		{Name: "menu_category.create", Description: "Create menu categories"},
		{Name: "menu_category.update", Description: "Update menu categories"},
		{Name: "menu_category.delete", Description: "Delete menu categories"},

		{Name: "product.read", Description: "View products"},
		{Name: "product.create", Description: "Create products"},
		{Name: "product.update", Description: "Update products"},
		{Name: "product.delete", Description: "Delete products"},
		{Name: "product.update_availability", Description: "Change product availability"},

		{Name: "cart.read_own", Description: "View personal cart"},
		{Name: "cart.update_own", Description: "Update personal cart"},

		{Name: "order.create", Description: "Create orders"},
		{Name: "order.read_own", Description: "View personal orders"},
		{Name: "order.cancel_own", Description: "Cancel personal orders"},

		{Name: "order.read_restaurant", Description: "View own restaurant orders"},
		{Name: "order.update_restaurant", Description: "Update own restaurant orders"},

		{Name: "order.read_assigned", Description: "View assigned delivery orders"},
		{Name: "order.update_delivery", Description: "Update delivery order status"},

		{Name: "delivery.read_assigned", Description: "View assigned deliveries"},
		{Name: "delivery.update_status", Description: "Update delivery status"},
		{Name: "delivery.update_location", Description: "Update delivery location"},

		{Name: "admin.user.read", Description: "View all users"},
		{Name: "admin.user.update", Description: "Update users"},
		{Name: "admin.user.deactivate", Description: "Activate or deactivate users"},
		// Provisioned but not enforced yet: it only lands in a database
		// on the next db-reset (Seed runs only as part of the destructive
		// reset), and enforcing it before then would 403 every caller.
		// POST /api/admin/users is gated by the admin role alone until
		// the permission exists; see PermAdminUserCreate.
		{Name: "admin.user.create", Description: "Create users"},

		{Name: "admin.restaurant.read", Description: "View all restaurants"},
		{Name: "admin.restaurant.approve", Description: "Approve restaurants"},
		{Name: "admin.restaurant.reject", Description: "Reject restaurants"},
		{Name: "admin.restaurant.update", Description: "Update any restaurant"},
		{Name: "admin.restaurant.delete", Description: "Delete any restaurant"},

		{Name: "admin.order.read", Description: "View all orders"},
		{Name: "admin.order.update", Description: "Update any order"},

		{Name: "admin.delivery.manage", Description: "Manage delivery assignments and drivers"},

		{Name: "admin.role.manage", Description: "Manage roles"},
		{Name: "admin.permission.manage", Description: "Manage permissions"},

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
		"customer": {
			"profile.read",
			"profile.update",
			"restaurant.read",
			"restaurant_category.read",
			"menu_category.read",
			"product.read",
			"cart.read_own",
			"cart.update_own",
			"order.create",
			"order.read_own",
			"order.cancel_own",
		},

		"restaurant_owner": {
			"profile.read",
			"profile.update",
			"restaurant.read",
			"restaurant.create",
			"restaurant.update_own",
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

	adminPermissions := make([]string, 0, len(permissionMap))

	for permissionName := range permissionMap {
		adminPermissions = append(adminPermissions, permissionName)
	}

	rolePermissions["admin"] = adminPermissions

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
		{"Sator Restaurant 3", "restaurant3@sator.local", "+15550001010", "restaurant_owner"},
		{"Sator Restaurant 4", "restaurant4@sator.local", "+15550001011", "restaurant_owner"},
		{"Sator Restaurant 5", "restaurant5@sator.local", "+15550001012", "restaurant_owner"},
		{"Sator Restaurant 6", "restaurant6@sator.local", "+15550001013", "restaurant_owner"},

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

	owner3, exists := userMap["restaurant3@sator.local"]
	if !exists {
		return fmt.Errorf("restaurant owner 3 not found")
	}

	owner4, exists := userMap["restaurant4@sator.local"]
	if !exists {
		return fmt.Errorf("restaurant owner 4 not found")
	}

	owner5, exists := userMap["restaurant5@sator.local"]
	if !exists {
		return fmt.Errorf("restaurant owner 5 not found")
	}

	owner6, exists := userMap["restaurant6@sator.local"]
	if !exists {
		return fmt.Errorf("restaurant owner 6 not found")
	}

	categoryNames := []string{
		"burgers",
		"pizza",
		"paste",
		"grills",
		"seafood",
		"desserts",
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

	type productSeed struct {
		Name                   string
		Description            string
		Price                  float64
		PreparationTimeMinutes int
	}

	type menuCategorySeed struct {
		Name        string
		Description string
		Products    []productSeed
	}

	type restaurantSeed struct {
		Name        string
		Description string
		Phone       string
		OwnerID     uuid.UUID
		Street      string
		Categories  []string
		Menu        []menuCategorySeed
	}

	restaurants := []restaurantSeed{
		{
			Name:        "Pizza House",
			Description: "Fresh Italian pizza and delicious pasta.",
			Phone:       "+201000000001",
			OwnerID:     owner1.ID,
			Street:      "Demo Street 1",
			Categories:  []string{"pizza"},
			Menu: []menuCategorySeed{
				{
					Name:        "Pizzas",
					Description: "Fresh pizzas prepared to order.",
					Products: []productSeed{
						{"Garden Margherita", "Tomato, mozzarella, basil, and olive oil.", 165, 20},
						{"Smoky Chicken", "Grilled chicken, smoked cheese, and barbecue sauce.", 220, 25},
						{"Roasted Veggie", "Roasted peppers, mushrooms, olives, and mozzarella.", 190, 22},
					},
				},
				{
					Name:        "Pasta",
					Description: "Pasta tossed with freshly prepared sauces.",
					Products: []productSeed{
						{"Creamy Mushroom Penne", "Penne pasta, mushrooms, and a light cream sauce.", 175, 18},
						{"Tomato Basil Rigatoni", "Rigatoni with slow-cooked tomato and fresh basil.", 160, 18},
					},
				},
			},
		},
		{
			Name:        "Italian Corner",
			Description: "Authentic Italian food and homemade pasta.",
			Phone:       "+201000000002",
			OwnerID:     owner2.ID,
			Street:      "Demo Street 2",
			Categories:  []string{"paste"},
			Menu: []menuCategorySeed{
				{
					Name:        "Pasta",
					Description: "Comforting pasta dishes with simple ingredients.",
					Products: []productSeed{
						{"Lemon Chicken Fettuccine", "Fettuccine, grilled chicken, and lemon cream.", 210, 22},
						{"Spinach Ricotta Ravioli", "Ravioli filled with ricotta and spinach in tomato sauce.", 225, 24},
						{"Garlic Mushroom Linguine", "Linguine with mushrooms, garlic, and parmesan.", 185, 20},
					},
				},
				{
					Name:        "Pizzas",
					Description: "Oven-baked pizzas with classic toppings.",
					Products: []productSeed{
						{"Four Cheese Pizza", "Mozzarella, parmesan, cheddar, and blue cheese.", 230, 24},
						{"Olive Garden Pizza", "Olives, peppers, mushrooms, and mozzarella.", 195, 22},
					},
				},
			},
		},
		{
			Name:        "Burger Station",
			Description: "Fresh burgers and delicious sandwiches.",
			Phone:       "+201000000003",
			OwnerID:     owner3.ID,
			Street:      "Demo Street 3",
			Categories:  []string{"burgers"},
			Menu: []menuCategorySeed{{
				Name:        "Burgers",
				Description: "Burgers served hot with your choice of toppings.",
				Products: []productSeed{
					{"Classic Stack", "Beef patty, cheddar, lettuce, tomato, and house sauce.", 185, 16},
					{"Crispy Chicken Burger", "Crispy chicken, pickles, lettuce, and herb mayo.", 165, 15},
					{"Mushroom Swiss Burger", "Beef patty, sauteed mushrooms, and Swiss cheese.", 205, 18},
				},
			}},
		},
		{
			Name:        "Grill Master",
			Description: "Traditional grilled meat and chicken.",
			Phone:       "+201000000004",
			OwnerID:     owner4.ID,
			Street:      "Demo Street 4",
			Categories:  []string{"grills"},
			Menu: []menuCategorySeed{{
				Name:        "From the Grill",
				Description: "Seasoned and grilled over an open flame.",
				Products: []productSeed{
					{"Charcoal Chicken Plate", "Grilled chicken with rice and garlic sauce.", 245, 30},
					{"Kofta Skewers", "Grilled kofta skewers with salad and flatbread.", 230, 25},
					{"Mixed Grill", "Chicken, kofta, and grilled vegetables served together.", 320, 35},
				},
			}},
		},
		{
			Name:        "Ocean Basket",
			Description: "Fresh seafood and delicious fish dishes.",
			Phone:       "+201000000005",
			OwnerID:     owner5.ID,
			Street:      "Demo Street 5",
			Categories:  []string{"seafood"},
			Menu: []menuCategorySeed{{
				Name:        "Seafood",
				Description: "Seafood prepared fresh and served with house sides.",
				Products: []productSeed{
					{"Lemon Herb Fish", "Grilled white fish with lemon herbs and rice.", 285, 28},
					{"Crispy Fish Sandwich", "Crispy fish fillet, slaw, and tartar sauce.", 195, 20},
					{"Garlic Shrimp Bowl", "Sauteed shrimp with garlic rice and greens.", 275, 24},
				},
			}},
		},
		{
			Name:        "Sweet Heaven",
			Description: "Cakes, desserts and sweet treats.",
			Phone:       "+201000000006",
			OwnerID:     owner6.ID,
			Street:      "Demo Street 6",
			Categories:  []string{"desserts"},
			Menu: []menuCategorySeed{{
				Name:        "Desserts",
				Description: "A little something sweet for any time of day.",
				Products: []productSeed{
					{"Chocolate Fudge Slice", "Rich chocolate cake with smooth fudge icing.", 110, 5},
					{"Pistachio Cheesecake", "Creamy cheesecake finished with pistachio crumbs.", 135, 5},
					{"Strawberry Cream Cup", "Fresh strawberries layered with vanilla cream.", 95, 5},
				},
			}},
		},
	}

	for _, seed := range restaurants {
		description := seed.Description

		restaurant := models.Restaurant{
			OwnerID:     seed.OwnerID,
			Name:        seed.Name,
			Description: &description,
			Phone:       seed.Phone,
			City:        "Tanta",
			Location:    seed.Street,
			Area:        "City Center",
			Street:      seed.Street,
		}

		if err := tx.Create(&restaurant).Error; err != nil {
			return fmt.Errorf(
				"create restaurant %s: %w",
				seed.Name,
				err,
			)
		}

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

		if len(categories) == 0 {
			return fmt.Errorf("restaurant %s must have at least one restaurant category", seed.Name)
		}
		if err := tx.Model(&restaurant).
			Association("RestaurantCategories").
			Append(&categories); err != nil {
			return fmt.Errorf(
				"attach categories to restaurant %s: %w",
				seed.Name,
				err,
			)
		}

		for _, menuSeed := range seed.Menu {
			for _, productSeed := range menuSeed.Products {
				productDescription := productSeed.Description
				product := models.Product{
					RestaurantID:           restaurant.ID,
					CategoryID:             categories[0].ID,
					Name:                   productSeed.Name,
					Description:            &productDescription,
					Price:                  productSeed.Price,
					PreparationTimeMinutes: productSeed.PreparationTimeMinutes,
					IsAvailable:            true,
				}
				if err := tx.Create(&product).Error; err != nil {
					return fmt.Errorf(
						"create product %s for %s: %w",
						productSeed.Name,
						seed.Name,
						err,
					)
				}
			}
		}
	}

	return nil
}

// seedOrders creates demo orders across the supported order lifecycle.
func seedOrders(tx *gorm.DB, userMap map[string]models.User) error {
	user := func(email string) (models.User, error) {
		u, ok := userMap[email]
		if !ok {
			return u, fmt.Errorf("seed user %s not found", email)
		}
		return u, nil
	}

	restaurant := func(name string) (models.Restaurant, error) {
		var r models.Restaurant
		if err := tx.First(&r, "name = ?", name).Error; err != nil {
			return r, fmt.Errorf("seed restaurant %s: %w", name, err)
		}
		return r, nil
	}

	product := func(name string) (models.Product, error) {
		var p models.Product
		if err := tx.First(&p, "name = ?", name).Error; err != nil {
			return p, fmt.Errorf("seed product %s: %w", name, err)
		}
		return p, nil
	}

	type itemSeed struct {
		product string
		qty     int
	}

	type orderSeed struct {
		customer     string
		restaurant   string
		status       string
		items        []itemSeed
		driver       string // email of the assigned delivery man, "" = none
		cancelReason string // "" = not cancelled
		hoursAgo     int
	}

	orders := []orderSeed{
		{
			customer: "customer1@sator.local", restaurant: "Pizza House",
			status: models.OrderStatusPending, hoursAgo: 1,
			items: []itemSeed{
				{"Garden Margherita", 2},
				{"Smoky Chicken", 1},
			},
		},
		{
			customer: "customer2@sator.local", restaurant: "Burger Station",
			status: models.OrderStatusAssigned,
			driver: "driver3@sator.local", hoursAgo: 3,
			items: []itemSeed{
				{"Classic Stack", 1},
				{"Crispy Chicken Burger", 1},
			},
		},
		{
			customer: "customer1@sator.local", restaurant: "Italian Corner",
			status: models.OrderStatusAssigned,
			driver: "driver2@sator.local", hoursAgo: 5,
			items: []itemSeed{
				{"Lemon Chicken Fettuccine", 2},
			},
		},
		{
			customer: "customer3@sator.local", restaurant: "Pizza House",
			status: models.OrderStatusAssigned,
			driver: "driver1@sator.local", hoursAgo: 7,
			items: []itemSeed{
				{"Roasted Veggie", 1},
				{"Creamy Mushroom Penne", 1},
			},
		},
		{
			customer: "customer2@sator.local", restaurant: "Burger Station",
			status: models.OrderStatusPickedUp,
			driver: "driver1@sator.local", hoursAgo: 9,
			items: []itemSeed{
				{"Mushroom Swiss Burger", 2},
			},
		},
		{
			customer: "customer1@sator.local", restaurant: "Grill Master",
			status: models.OrderStatusDelivered,
			driver: "driver2@sator.local", hoursAgo: 26,
			items: []itemSeed{
				{"Mixed Grill", 1},
			},
		},
		{
			customer: "customer3@sator.local", restaurant: "Ocean Basket",
			status:       models.OrderStatusCancelled,
			cancelReason: "Changed my mind", hoursAgo: 30,
			items: []itemSeed{
				{"Lemon Herb Fish", 1},
			},
		},
	}

	for _, seed := range orders {
		cust, err := user(seed.customer)
		if err != nil {
			return err
		}
		rest, err := restaurant(seed.restaurant)
		if err != nil {
			return err
		}

		var items []models.OrderItem
		subtotal := 0.0
		for _, item := range seed.items {
			p, err := product(item.product)
			if err != nil {
				return err
			}
			lineTotal := p.Price * float64(item.qty)
			subtotal += lineTotal
			items = append(items, models.OrderItem{
				ProductID:   p.ID,
				ProductName: p.Name,
				UnitPrice:   p.Price,
				Quantity:    item.qty,
				LineTotal:   lineTotal,
			})
		}

		method := "cash_on_delivery"
		createdAt := time.Now().Add(-time.Duration(seed.hoursAgo) * time.Hour)

		order := models.Order{
			CustomerID:     cust.ID,
			RestaurantID:   rest.ID,
			Status:         seed.status,
			PaymentMethod:  &method,
			PaymentStatus:  "unpaid",
			Subtotal:       subtotal,
			DeliveryFee:    0,
			Total:          subtotal,
			DeliveryCity:   "Tanta",
			DeliveryArea:   "City Center",
			DeliveryStreet: "Demo Street 1",
			DeliveryPhone:  cust.Phone,
			CreatedAt:      createdAt,
			UpdatedAt:      createdAt,
		}

		var driver *models.User
		if seed.driver != "" {
			d, err := user(seed.driver)
			if err != nil {
				return err
			}
			driver = &d
			order.DeliveryManID = &d.ID
		}

		if seed.cancelReason != "" {
			reason := seed.cancelReason
			cancelledAt := createdAt.Add(30 * time.Minute)
			order.CancelReason = &reason
			order.CancelledAt = &cancelledAt
		}

		if err := tx.Omit(clause.Associations).Create(&order).Error; err != nil {
			return fmt.Errorf("create seed order for %s: %w", seed.customer, err)
		}

		for i := range items {
			items[i].OrderID = order.ID
			items[i].CreatedAt = createdAt
			items[i].UpdatedAt = createdAt
			if err := tx.Omit(clause.Associations).Create(&items[i]).Error; err != nil {
				return fmt.Errorf("create seed order item %s: %w", items[i].ProductName, err)
			}
		}

		delivery := models.Delivery{
			OrderID:   order.ID,
			CreatedAt: createdAt,
			UpdatedAt: createdAt,
		}
		if driver != nil {
			delivery.DeliveryManID = &driver.ID
			assignedAt := createdAt.Add(30 * time.Minute)
			delivery.AssignedAt = &assignedAt
			if seed.status == models.OrderStatusPickedUp {
				delivery.PickedUpAt = &assignedAt
			}
			if seed.status == models.OrderStatusDelivered {
				deliveredAt := createdAt.Add(50 * time.Minute)
				delivery.PickedUpAt = &assignedAt
				delivery.DeliveredAt = &deliveredAt
			}
		}
		if err := tx.Omit(clause.Associations).Create(&delivery).Error; err != nil {
			return fmt.Errorf("create seed delivery for order %s: %w", order.ID, err)
		}
	}

	return nil
}


package database

import (
	"gorm.io/gorm"
	"sator.local/backend/internal/models"
)

func Seed(db *gorm.DB) error {
	return db.Transaction(func(tx *gorm.DB) error {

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
				return err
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
				return err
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
				return err
			}
			for _, permissionName := range permissionNames {
				var permission models.Permission
				if err := tx.Where("name = ?", permissionName).
					First(&permission).Error; err != nil {
					return err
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
					return err
				}
			}
		}
		return nil
	})
}

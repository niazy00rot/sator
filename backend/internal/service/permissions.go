package service

const (
	PermProfileUpdate       = "profile.update"
	PermRestaurantCreate    = "restaurant.create"
	PermRestaurantManageAny = "admin.restaurant.update"

	PermMenuCategoryCreate = "menu_category.create"
	PermMenuCategoryUpdate = "menu_category.update"
	PermMenuCategoryDelete = "menu_category.delete"

	PermProductCreate             = "product.create"
	PermProductUpdate             = "product.update"
	PermProductDelete             = "product.delete"
	PermProductUpdateAvailability = "product.update_availability"

	PermCartReadOwn   = "cart.read_own"
	PermCartUpdateOwn = "cart.update_own"

	PermOrderCreate           = "order.create"
	PermOrderReadOwn          = "order.read_own"
	PermOrderCancelOwn        = "order.cancel_own"
	PermOrderReadRestaurant   = "order.read_restaurant"
	PermOrderUpdateRestaurant = "order.update_restaurant"
	PermOrderReadAssigned     = "order.read_assigned"
	PermOrderUpdateDelivery   = "order.update_delivery"
	PermAdminOrderRead        = "admin.order.read"
	PermAdminOrderUpdate      = "admin.order.update"

	PermAdminUserRead       = "admin.user.read"
	PermAdminUserUpdate     = "admin.user.update"
	PermAdminUserDeactivate = "admin.user.deactivate"
	// PermAdminUserCreate is provisioned by seed.go but NOT enforced yet:
	// the permission row only appears in a database after the next
	// db-reset, and RequirePermission would 403 every caller until then
	// (a missing permission simply counts as not held). POST
	// /api/admin/users is therefore gated by the admin role alone until
	// the permission exists; wire this constant in once a db-reset has
	// provisioned it.
	PermAdminUserCreate = "admin.user.create"

	PermDeliveryReadAssigned   = "delivery.read_assigned"
	PermDeliveryUpdateStatus   = "delivery.update_status"
	PermDeliveryUpdateLocation = "delivery.update_location"
	PermAdminDeliveryManage    = "admin.delivery.manage"
)

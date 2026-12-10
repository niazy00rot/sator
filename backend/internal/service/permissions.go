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
	PermAdminUserCreate = "admin.user.create"

	PermDeliveryReadAssigned   = "delivery.read_assigned"
	PermDeliveryUpdateStatus   = "delivery.update_status"
	PermDeliveryUpdateLocation = "delivery.update_location"
	PermAdminDeliveryManage    = "admin.delivery.manage"
)

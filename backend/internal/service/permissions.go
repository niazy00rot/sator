package service

const (
	PermRestaurantCreate    = "restaurant.create"
	PermRestaurantManageAny = "admin.restaurant.update"

	// Cart (customer only; see seed.go).
	PermCartReadOwn   = "cart.read_own"
	PermCartUpdateOwn = "cart.update_own"

	// Orders.
	PermOrderCreate           = "order.create"
	PermOrderReadOwn          = "order.read_own"
	PermOrderCancelOwn        = "order.cancel_own"
	PermOrderReadRestaurant   = "order.read_restaurant"
	PermOrderUpdateRestaurant = "order.update_restaurant"
	PermOrderReadAssigned     = "order.read_assigned"
	PermOrderUpdateDelivery   = "order.update_delivery"
	PermAdminOrderRead        = "admin.order.read"
	PermAdminOrderUpdate      = "admin.order.update"

	// Delivery.
	PermDeliveryReadAssigned   = "delivery.read_assigned"
	PermDeliveryUpdateStatus   = "delivery.update_status"
	PermDeliveryUpdateLocation = "delivery.update_location"
	PermAdminDeliveryManage    = "admin.delivery.manage"
)

// API client for the Sator backend. Mirrors the customer mobile app:
// base URL from EXPO_PUBLIC_API_URL, cookie auth (credentials: 'include'),
// no token is stored on the device.
import { router } from 'expo-router';

function getApiBaseUrl() {
  const url = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!url) {
    throw new Error('Set EXPO_PUBLIC_API_URL to the backend API URL.');
  }
  return url;
}

function buildUrl(path: string) {
  const baseUrl = getApiBaseUrl();
  const requestPath = baseUrl.endsWith('/api') && path.startsWith('/api/')
    ? path.slice(4)
    : path;
  return `${baseUrl}${requestPath}`;
}

// Auth endpoints never trigger a refresh: a 401 there means bad credentials
// (login), an already-dead session (logout) or the refresh itself failing.
function isAuthPath(path: string) {
  return (
    path.startsWith('/api/auth/driver/login') ||
    path.startsWith('/api/auth/driver/refresh') ||
    path.startsWith('/api/auth/driver/logout')
  );
}

// Single-flight refresh: concurrent 401s share one refresh request instead
// of racing each other and revoking each other's tokens.
let refreshPromise: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      // Raw fetch on purpose: this must not recurse into apiRequest.
      const response = await fetch(buildUrl('/api/auth/driver/refresh'), {
        method: 'POST',
        credentials: 'include',
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  _isRetry = false,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(buildUrl(path), {
    ...options,
    credentials: 'include',
    headers,
  });

  // The access token lives 15 minutes: on 401, refresh once and retry the
  // original request. If the refresh fails the session is gone — send the
  // user to the login screen instead of leaving a dead-end error screen.
  if (response.status === 401 && !_isRetry && !isAuthPath(path)) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiRequest<T>(path, options, true);
    }
    router.replace('/login');
  }

  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;
    try {
      const payload: unknown = await response.json();
      if (payload && typeof payload === 'object') {
        if ('error' in payload && typeof payload.error === 'string') {
          message = payload.error;
        } else if ('message' in payload && typeof payload.message === 'string') {
          message = payload.message;
        }
      }
    } catch {
      // Some successful empty responses and error responses have no JSON body.
    }
    const error = new Error(message) as Error & { status: number };
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export function getErrorStatus(error: unknown) {
  return error && typeof error === 'object' && 'status' in error &&
    typeof error.status === 'number'
    ? error.status
    : undefined;
}

export function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

// ---------------------------------------------------------------------------
// Types (mirror the backend DTOs)
// ---------------------------------------------------------------------------

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
};

export type OrderStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'CANCELLED';

export type OrderProgressStatus = 'PICKED_UP' | 'DELIVERED';

export type Delivery = {
  id: string;
  order_id: string;
  delivery_man_id: string | null;
  assigned_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  current_latitude: number | null;
  current_longitude: number | null;
  created_at: string;
  updated_at: string;
};

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  note: string | null;
};

export type Order = {
  id: string;
  customer_id: string;
  restaurant_id: string;
  restaurant_name: string;
  delivery_man_id: string | null;
  status: OrderStatus;
  payment_method: string | null;
  payment_status: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  delivery_city: string;
  delivery_area: string;
  delivery_street: string;
  delivery_building_number: string | null;
  delivery_latitude: number | null;
  delivery_longitude: number | null;
  delivery_phone: string;
  note: string | null;
  items: OrderItem[];
  created_at: string;
  updated_at: string;
};

export type OrderProgressResponse = {
  order: Order;
  delivery: Delivery;
};

export type Restaurant = {
  id: string;
  name: string;
  phone: string;
  city: string;
  location: string;
  area: string;
  street: string;
  building_number: string | null;
};

export type Page<T> = {
  items: T[];
  page: number;
  page_size: number;
  total: number;
};

/** A delivery with the order and restaurant it belongs to. */
export type DeliveryDetails = {
  delivery: Delivery;
  order: Order;
  restaurant: Restaurant;
};

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export async function login(email: string, password: string) {
  await apiRequest('/api/auth/driver/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function logout(): Promise<boolean> {
  // Local state is cleared even when the server call fails: the user asked
  // to log out, and the caller decides how to surface the failure.
  clearRestaurantCache();
  try {
    await apiRequest('/api/auth/driver/logout', { method: 'POST' });
    return true;
  } catch {
    // Logging out is best-effort: the session cookie may already be gone.
    return false;
  }
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
) {
  await apiRequest('/api/auth/driver/change-password', {
    method: 'POST',
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
}

export async function getMe(): Promise<UserProfile> {
  const payload = await apiRequest<{ message: string; data: UserProfile }>('/api/auth/driver/me');
  return payload.data;
}

/**
 * Guard for protected screens: returns the profile when the signed-in user
 * is a delivery driver, otherwise logs the session out and sends the user
 * to the login screen. Returns null after redirecting, so callers stop.
 */
export async function requireDeliveryDriver(): Promise<UserProfile | null> {
  const me = await getMe();
  if (me.role !== 'delivery_man') {
    await logout();
    router.replace('/login');
    return null;
  }
  return me;
}

// ---------------------------------------------------------------------------
// Deliveries
// ---------------------------------------------------------------------------

export async function listAssignedDeliveries(
  page = 1,
  pageSize = 50,
): Promise<Page<Delivery>> {
  return apiRequest<Page<Delivery>>(
    `/api/deliveries/assigned?page=${page}&page_size=${pageSize}`,
  );
}

export async function listAvailableOrders(
  page = 1,
  pageSize = 100,
): Promise<Page<Order>> {
  return apiRequest<Page<Order>>(
    `/api/deliveries/available?page=${page}&page_size=${pageSize}`,
  );
}

export async function listAllAvailableOrders(): Promise<Order[]> {
  const firstPage = await listAvailableOrders();
  const orders = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / firstPage.page_size);
  for (let page = 2; page <= pageCount; page += 1) {
    const nextPage = await listAvailableOrders(page, firstPage.page_size);
    orders.push(...nextPage.items);
  }
  return orders;
}

export async function claimOrder(id: string): Promise<Order> {
  return apiRequest<Order>(`/api/orders/${id}/claim`, { method: 'POST' });
}

export async function getDelivery(id: string): Promise<Delivery> {
  return apiRequest<Delivery>(`/api/deliveries/${id}`);
}

export async function getOrder(id: string): Promise<Order> {
  return apiRequest<Order>(`/api/orders/${id}`);
}

export async function getRestaurant(id: string): Promise<Restaurant> {
  return apiRequest<Restaurant>(`/api/restaurants/${id}`);
}

export async function updateOrderProgressFromDelivery(
  id: string,
  status: OrderProgressStatus,
): Promise<OrderProgressResponse> {
  return apiRequest<OrderProgressResponse>(`/api/deliveries/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function updateDeliveryLocation(
  id: string,
  latitude: number,
  longitude: number,
): Promise<Delivery> {
  return apiRequest<Delivery>(`/api/deliveries/${id}/location`, {
    method: 'PATCH',
    body: JSON.stringify({ latitude, longitude }),
  });
}

// The delivery endpoints return the delivery only, so the order and the
// restaurant are fetched alongside it. Restaurants are cached per id because
// several deliveries usually belong to the same few restaurants.
const restaurantCache = new Map<string, Promise<Restaurant>>();

/** Drop all cached restaurants — called on logout so the next driver never
 * sees the previous driver's cached data. */
export function clearRestaurantCache() {
  restaurantCache.clear();
}

export function getCachedRestaurant(id: string): Promise<Restaurant> {
  const cached = restaurantCache.get(id);
  if (cached) return cached;
  const request = getRestaurant(id);
  restaurantCache.set(id, request);
  request.catch(() => {
    restaurantCache.delete(id);
  });
  return request;
}

export async function getDeliveryDetails(id: string): Promise<DeliveryDetails> {
  const delivery = await getDelivery(id);
  const order = await getOrder(delivery.order_id);
  const restaurant = await getCachedRestaurant(order.restaurant_id);
  return { delivery, order, restaurant };
}

/** Fetch orders for a page of deliveries in parallel (best-effort per order). */
export async function getOrdersForDeliveries(
  deliveries: Delivery[],
): Promise<Map<string, Order>> {
  const results = await Promise.all(
    deliveries.map(async (delivery) => {
      try {
        const order = await getOrder(delivery.order_id);
        return [delivery.id, order] as const;
      } catch {
        return null;
      }
    }),
  );
  const map = new Map<string, Order>();
  for (const entry of results) {
    if (entry) map.set(entry[0], entry[1]);
  }
  return map;
}

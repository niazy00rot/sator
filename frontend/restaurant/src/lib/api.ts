// Typed client for the sator Go backend.
//
// Auth is cookie based: POST /api/auth/login sets HttpOnly access/refresh
// cookies, so every request goes out with `credentials: "include"` and no
// token is ever stored in JS. The backend also accepts an
// `Authorization: Bearer` header, but cookies are the primary path.

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function apiBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!base) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured");
  }
  return base;
}

type ApiInit = Omit<RequestInit, "credentials">;

type ApiOptions = {
  // Refresh + retry still happen, but a final 401 must NOT bounce the user
  // to /login. Used by endpoints where a 401 means "wrong input", not
  // "dead session" (e.g. change-password with a wrong current password).
  skipLoginRedirect?: boolean;
};

const LOGIN_PATH = "/api/auth/login";
const REFRESH_PATH = "/api/auth/refresh";

// Single-flight refresh: concurrent 401s share one in-flight refresh
// promise instead of each firing its own POST /api/auth/refresh.
let refreshPromise: Promise<boolean> | null = null;

function localeFromPathname(pathname: string): "en" | "ar" {
  const first = pathname.split("/").filter(Boolean)[0];
  return first === "ar" ? "ar" : "en";
}

// Send the browser to the login page, preserving the current location as
// ?next= so the user lands back where they were. Never redirect when
// already on the login page (the login page's own session check would
// loop) and never from the server (there is no window there).
function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  const locale = localeFromPathname(pathname);
  if (pathname === `/${locale}/login` || pathname.startsWith(`/${locale}/login/`)) return;
  // Full navigation (not router.push): the fetch helper runs outside
  // React event handlers, and replace() avoids leaving the dead
  // session's page in the history stack.
  window.location.replace(`/${locale}/login?next=${encodeURIComponent(`${pathname}${search}`)}`);
}

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch(`${apiBaseUrl()}${REFRESH_PATH}`, {
          method: "POST",
          credentials: "include",
        });
        return response.ok;
      } catch {
        return false;
      }
    })();
    // Drop the shared promise once it settles so the next 401 starts a
    // fresh refresh instead of reusing a stale result.
    void refreshPromise.finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

function errorFromPayload(status: number, payload: unknown): ApiError {
  const message =
    payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : `Request failed (HTTP ${status})`;
  // Backend validation errors carry the useful detail separately
  // (e.g. which field failed); surface it instead of the bare
  // "validation failed" string.
  const details =
    payload && typeof payload === "object" && "details" in payload && typeof payload.details === "string"
      ? payload.details
      : "";
  return new ApiError(status, details ? `${message}: ${details}` : message);
}

async function apiFetch<T>(path: string, init: ApiInit = {}, options: ApiOptions = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const doRequest = async (): Promise<{ response: Response; payload: unknown }> => {
    const response = await fetch(`${apiBaseUrl()}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
    const payload: unknown = response.status === 204 ? null : await response.json().catch(() => null);
    return { response, payload };
  };

  let { response, payload } = await doRequest();

  // 401 = the short-lived access token (15 min TTL) expired. Try one
  // silent refresh, then retry the original request once. Never refresh
  // for the login endpoint itself (its 401 means invalid credentials)
  // or for the refresh endpoint itself.
  if (response.status === 401 && path !== LOGIN_PATH && path !== REFRESH_PATH) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      ({ response, payload } = await doRequest());
    }
    if (response.status === 401) {
      if (!options.skipLoginRedirect) redirectToLogin();
      throw errorFromPayload(response.status, payload);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (!response.ok) {
    // 403 included: callers (e.g. the dashboard layout) turn it into a
    // friendly "wrong account type" message instead of the raw string.
    throw errorFromPayload(response.status, payload);
  }

  return payload as T;
}

function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  return apiFetch<T>(path, { method: "POST", body: formData });
}

// ---------- image uploads (mirror backend/internal/service/upload.go) ----------

// Backend accepts JPEG, PNG and WebP only, at most 5 MB, sniffed from the
// file bytes. Check up front so a bad file is rejected without uploading it.
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function validateImageFile(file: File): "too_large" | "invalid_type" | null {
  if (file.type && !(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "invalid_type";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "too_large";
  }
  return null;
}

// ---------- shared types (mirror backend/internal/dto) ----------

export type PageResponse<T> = {
  items: T[];
  page: number;
  page_size: number;
  total: number;
};

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
};

export type RestaurantCategory = {
  id: string;
  name: string;
};

export type Restaurant = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  phone: string;
  email: string | null;
  status: string;
  is_open: boolean;
  commission_rate?: number | null;
  city: string;
  area: string;
  street: string;
  building_number: string | null;
  latitude: number | null;
  longitude: number | null;
  categories: RestaurantCategory[];
  created_at: string;
  updated_at: string;
};

export type MenuCategory = {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  products?: Product[];
  created_at: string;
  updated_at: string;
};

export type Product = {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  preparation_time_minutes: number;
  is_available: boolean;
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
  delivery_man_id: string | null;
  status: string;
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
  cancel_reason: string | null;
  cancelled_at: string | null;
  items: OrderItem[];
  created_at: string;
  updated_at: string;
};

// ---------- order statuses (backend/internal/service/order.go) ----------

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "picked_up",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

// What a restaurant owner may move an order to, from each status.
// The backend enforces the same transitions; this only drives the UI.
export const RESTAURANT_NEXT_STATUSES: Record<string, OrderStatus[]> = {
  pending: ["confirmed"],
  confirmed: ["preparing"],
  preparing: ["ready"],
  ready: [],
  picked_up: [],
  delivered: [],
  cancelled: [],
};

export function canRestaurantCancel(status: string): boolean {
  return status === "pending" || status === "confirmed";
}

export type Driver = {
  id: string;
  name: string;
  email: string;
  phone: string;
};

// ---------- auth ----------

export async function login(email: string, password: string): Promise<{ message: string; user: Omit<UserProfile, "role"> }> {
  return apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function logout(): Promise<void> {
  await apiFetch("/api/auth/logout", { method: "POST" });
}

export async function getMe(): Promise<UserProfile> {
  const payload = await apiFetch<{ message: string; data: UserProfile }>("/api/auth/me");
  return payload.data;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  // A 401 here means the current password is wrong, not a dead session:
  // refresh + retry still apply, but never bounce to /login over it.
  await apiFetch(
    "/api/auth/change-password",
    {
      method: "POST",
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    },
    { skipLoginRedirect: true },
  );
}

export async function forgotPassword(email: string): Promise<void> {
  await apiFetch(
    "/api/auth/forgot-password",
    { method: "POST", body: JSON.stringify({ email }) },
    { skipLoginRedirect: true },
  );
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await apiFetch(
    "/api/auth/reset-password",
    { method: "POST", body: JSON.stringify({ token, new_password: newPassword }) },
    { skipLoginRedirect: true },
  );
}

// ---------- restaurants ----------

export async function listMyRestaurants(page = 1, pageSize = 20): Promise<PageResponse<Restaurant>> {
  return apiFetch(`/api/restaurants/mine?page=${page}&page_size=${pageSize}`);
}

export async function getRestaurant(id: string): Promise<Restaurant> {
  return apiFetch(`/api/restaurants/${id}`);
}

export type UpdateRestaurantInput = {
  name?: string;
  description?: string | null;
  logo_url?: string | null;
  cover_image_url?: string | null;
  phone?: string;
  email?: string | null;
  city?: string;
  area?: string;
  street?: string;
  building_number?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export async function updateRestaurant(id: string, input: UpdateRestaurantInput): Promise<Restaurant> {
  return apiFetch(`/api/restaurants/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function setRestaurantOpen(id: string, isOpen: boolean): Promise<Restaurant> {
  return apiFetch(`/api/restaurants/${id}/open`, {
    method: "PATCH",
    body: JSON.stringify({ is_open: isOpen }),
  });
}

export type CreateRestaurantInput = {
  name: string;
  phone: string;
  city: string;
  area: string;
  street: string;
  description?: string;
  email?: string;
  building_number?: string;
  category_ids?: string[];
};

export async function createRestaurant(input: CreateRestaurantInput): Promise<Restaurant> {
  return apiFetch("/api/restaurants", {
    method: "POST",
    body: JSON.stringify({ ...input, category_ids: input.category_ids ?? [] }),
  });
}

export async function listRestaurantCategories(): Promise<RestaurantCategory[]> {
  return apiFetch("/api/restaurant-categories");
}

export async function uploadRestaurantLogo(id: string, file: File): Promise<Restaurant> {
  const formData = new FormData();
  formData.append("image", file);
  return apiUpload(`/api/restaurants/${id}/logo`, formData);
}

export async function deleteRestaurantLogo(id: string): Promise<Restaurant> {
  return apiFetch(`/api/restaurants/${id}/logo`, { method: "DELETE" });
}

export async function uploadRestaurantCover(id: string, file: File): Promise<Restaurant> {
  const formData = new FormData();
  formData.append("image", file);
  return apiUpload(`/api/restaurants/${id}/cover`, formData);
}

export async function deleteRestaurantCover(id: string): Promise<Restaurant> {
  return apiFetch(`/api/restaurants/${id}/cover`, { method: "DELETE" });
}

// ---------- drivers ----------

export async function listDrivers(page = 1, pageSize = 100): Promise<PageResponse<Driver>> {
  return apiFetch(`/api/drivers?page=${page}&page_size=${pageSize}`);
}

// ---------- menu: categories & products ----------

export async function getMenu(restaurantId: string): Promise<MenuCategory[]> {
  return apiFetch(`/api/restaurants/${restaurantId}/menu`);
}

export type CategoryInput = {
  name: string;
  description?: string | null;
  image_url?: string | null;
  sort_order?: number | null;
  is_active?: boolean;
};

export async function createMenuCategory(restaurantId: string, input: CategoryInput): Promise<MenuCategory> {
  return apiFetch(`/api/restaurants/${restaurantId}/menu-categories`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateMenuCategory(id: string, input: Partial<CategoryInput>): Promise<MenuCategory> {
  return apiFetch(`/api/menu-categories/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function deleteMenuCategory(id: string): Promise<void> {
  await apiFetch(`/api/menu-categories/${id}`, { method: "DELETE" });
}

export type ProductInput = {
  category_id: string;
  name: string;
  description?: string | null;
  price: number;
  image_url?: string | null;
  preparation_time_minutes?: number | null;
  is_available?: boolean;
};

export async function createProduct(restaurantId: string, input: ProductInput): Promise<Product> {
  return apiFetch(`/api/restaurants/${restaurantId}/products`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateProduct(id: string, input: Partial<ProductInput>): Promise<Product> {
  return apiFetch(`/api/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function setProductAvailability(id: string, isAvailable: boolean): Promise<Product> {
  return apiFetch(`/api/products/${id}/availability`, {
    method: "PATCH",
    body: JSON.stringify({ is_available: isAvailable }),
  });
}

export async function deleteProduct(id: string): Promise<void> {
  await apiFetch(`/api/products/${id}`, { method: "DELETE" });
}

export async function uploadProductImage(id: string, file: File): Promise<Product> {
  const formData = new FormData();
  formData.append("image", file);
  return apiUpload(`/api/products/${id}/image`, formData);
}

export async function deleteProductImage(id: string): Promise<Product> {
  return apiFetch(`/api/products/${id}/image`, { method: "DELETE" });
}

// ---------- orders ----------

export async function listRestaurantOrders(
  status?: string,
  page = 1,
  pageSize = 20,
  restaurantId?: string,
): Promise<PageResponse<Order>> {
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  if (status) params.set("status", status);
  if (restaurantId) params.set("restaurant_id", restaurantId);
  return apiFetch(`/api/orders/restaurant/mine?${params.toString()}`);
}

export async function getOrder(id: string): Promise<Order> {
  return apiFetch(`/api/orders/${id}`);
}

export async function updateOrderStatus(id: string, status: OrderStatus, cancelReason?: string): Promise<Order> {
  return apiFetch(`/api/orders/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, cancel_reason: cancelReason ?? undefined }),
  });
}

export async function cancelOrder(id: string, reason?: string): Promise<Order> {
  return apiFetch(`/api/orders/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason: reason ?? undefined }),
  });
}

export async function assignDelivery(id: string, deliveryManId: string): Promise<Order> {
  return apiFetch(`/api/orders/${id}/assign-delivery`, {
    method: "POST",
    body: JSON.stringify({ delivery_man_id: deliveryManId }),
  });
}

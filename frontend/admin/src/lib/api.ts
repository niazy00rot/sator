// Typed client for the sator Go backend — admin side.
//
// Auth is cookie based: POST /api/auth/admin/login sets HttpOnly
// access/refresh cookies, so every request goes out with
// `credentials: "include"` and no token is ever stored in JS. The backend
// also accepts an `Authorization: Bearer` header, but cookies are the
// primary path.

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

// ---------- session refresh (single-flight) ----------

// Role-scoped auth endpoints: this app only ever talks to the admin auth
// namespace, so its cookies/session never collide with the customer or
// restaurant apps running in the same browser.
const AUTH_BASE = "/api/auth/admin";

// The access token lives 15 minutes, so a 401 usually just means it
// expired: refresh once and retry. Concurrent 401s share one in-flight
// refresh instead of racing each other.
let refreshPromise: Promise<void> | null = null;

function refreshAccessToken(): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await fetch(`${apiBaseUrl()}${AUTH_BASE}/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        throw new ApiError(response.status, "Session expired");
      }
    })();
    // Clear the shared promise once it settles so the next 401 starts a
    // fresh refresh. The trailing catch swallows the duplicate rejection
    // of the derived promise (callers await the original).
    void refreshPromise
      .finally(() => {
        refreshPromise = null;
      })
      .catch(() => undefined);
  }
  return refreshPromise;
}

function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const pathname = window.location.pathname;
  const locale = pathname.split("/")[1] === "ar" ? "ar" : "en";
  const loginPath = `/${locale}/login`;
  // Already on the login page: there is nowhere to redirect to, and
  // navigating would reload the page in a loop (e.g. the login page's
  // own getMe() check failing with no session at all).
  if (pathname === loginPath) return;
  const target = `${loginPath}?next=${encodeURIComponent(`${pathname}${window.location.search}`)}`;
  // Full-page navigation is deliberate here: the session is dead, so any
  // in-memory React state must go too. apiFetch is not a component and has
  // no router, so useRouter().replace() is not available.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(target);
}

async function doRequest(path: string, init: ApiInit): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body && typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : `Request failed (HTTP ${response.status})`;
    throw new ApiError(response.status, message);
  }

  return payload as T;
}

// A 401 from /api/auth/admin/login means invalid credentials, and retrying a
// failed refresh just loops — neither ever triggers a refresh.
function isRefreshable(path: string): boolean {
  return path !== `${AUTH_BASE}/login` && path !== `${AUTH_BASE}/refresh`;
}

async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<T> {
  const response = await doRequest(path, init);

  if (response.status === 401 && isRefreshable(path)) {
    try {
      await refreshAccessToken();
    } catch {
      redirectToLogin();
      throw new ApiError(401, "Session expired");
    }
    const retry = await doRequest(path, init);
    if (retry.status === 401) {
      redirectToLogin();
      throw new ApiError(401, "Session expired");
    }
    return parseResponse<T>(retry);
  }

  return parseResponse<T>(response);
}

function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  return apiFetch<T>(path, { method: "POST", body: formData });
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
  cancel_reason: string | null;
  cancelled_at: string | null;
  items: OrderItem[];
  created_at: string;
  updated_at: string;
};

// ---------- order statuses (backend/internal/service/order.go) ----------

export const ORDER_STATUSES = [
  "PENDING",
  "ASSIGNED",
  "PICKED_UP",
  "DELIVERED",
  "CANCELLED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function canAdminCancel(status: string): boolean {
  return status === "PENDING" || status === "ASSIGNED";
}

// ---------- restaurant statuses (backend/internal/models) ----------

export const RESTAURANT_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;

export type RestaurantStatus = (typeof RESTAURANT_STATUSES)[number];

export type Driver = {
  id: string;
  name: string;
  email: string;
  phone: string;
};

// ---------- auth ----------

export async function login(email: string, password: string): Promise<{ message: string; user: Omit<UserProfile, "role"> }> {
  return apiFetch(`${AUTH_BASE}/login`, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function logout(): Promise<void> {
  await apiFetch(`${AUTH_BASE}/logout`, { method: "POST" });
}

export async function getMe(): Promise<UserProfile> {
  const payload = await apiFetch<{ message: string; data: UserProfile }>(`${AUTH_BASE}/me`);
  return payload.data;
}

// ---------- restaurants (admin) ----------

export type ListRestaurantsQuery = {
  status?: string;
  q?: string;
  city?: string;
  all?: boolean;
  page?: number;
  pageSize?: number;
};

export async function listRestaurants(query: ListRestaurantsQuery = {}): Promise<PageResponse<Restaurant>> {
  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    page_size: String(query.pageSize ?? 20),
  });
  if (query.status) params.set("status", query.status);
  if (query.q) params.set("q", query.q);
  if (query.city) params.set("city", query.city);
  if (query.all) params.set("all", "true");
  return apiFetch(`/api/restaurants?${params.toString()}`);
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
  category_ids?: string[];
};

export async function updateRestaurant(id: string, input: UpdateRestaurantInput): Promise<Restaurant> {
  return apiFetch(`/api/restaurants/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export async function deleteRestaurant(id: string): Promise<void> {
  await apiFetch(`/api/restaurants/${id}`, { method: "DELETE" });
}

export async function updateRestaurantStatus(
  id: string,
  input: { status?: string; commission_rate?: number },
): Promise<Restaurant> {
  return apiFetch(`/api/restaurants/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function setRestaurantOpen(id: string, isOpen: boolean): Promise<Restaurant> {
  return apiFetch(`/api/restaurants/${id}/open`, {
    method: "PATCH",
    body: JSON.stringify({ is_open: isOpen }),
  });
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

// ---------- restaurant categories (admin only) ----------

export async function listRestaurantCategories(): Promise<RestaurantCategory[]> {
  return apiFetch("/api/restaurant-categories");
}

export async function createRestaurantCategory(name: string): Promise<RestaurantCategory> {
  return apiFetch("/api/restaurant-categories", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function deleteRestaurantCategory(id: string): Promise<void> {
  await apiFetch(`/api/restaurant-categories/${id}`, { method: "DELETE" });
}

// ---------- drivers ----------

export async function listDrivers(page = 1, pageSize = 100): Promise<PageResponse<Driver>> {
  return apiFetch(`/api/drivers?page=${page}&page_size=${pageSize}`);
}

// ---------- admin users ----------

export type AdminUserRole = "admin" | "restaurant_owner" | "delivery_man" | "customer";

export const ADMIN_USER_ROLES: AdminUserRole[] = [
  "admin",
  "restaurant_owner",
  "delivery_man",
  "customer",
];

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
};

export type ListAdminUsersQuery = {
  role?: string;
  search?: string;
  page?: number;
  pageSize?: number;
};

export async function listAdminUsers(query: ListAdminUsersQuery = {}): Promise<PageResponse<AdminUser>> {
  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    page_size: String(query.pageSize ?? 20),
  });
  if (query.role) params.set("role", query.role);
  if (query.search) params.set("search", query.search);
  return apiFetch(`/api/admin/users?${params.toString()}`);
}

export type CreateAdminUserInput = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: AdminUserRole;
};

export async function createAdminUser(input: CreateAdminUserInput): Promise<AdminUser> {
  return apiFetch("/api/admin/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export type UpdateAdminUserInput = {
  name?: string;
  email?: string;
  phone?: string | null;
  role?: AdminUserRole;
  is_active?: boolean;
};

export async function updateAdminUser(id: string, input: UpdateAdminUserInput): Promise<AdminUser> {
  return apiFetch(`/api/admin/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

// ---------- restaurants (admin) ----------

export type CreateRestaurantInput = {
  name: string;
  phone: string;
  city: string;
  area: string;
  street: string;
  description?: string;
  email?: string;
  building_number?: string;
  latitude?: number;
  longitude?: number;
  logo_url?: string;
  cover_image_url?: string;
  category_ids?: string[];
  owner_id?: string;
};

export async function createRestaurant(input: CreateRestaurantInput): Promise<Restaurant> {
  return apiFetch("/api/restaurants", {
    method: "POST",
    body: JSON.stringify({ ...input, category_ids: input.category_ids ?? [] }),
  });
}

// ---------- orders (admin) ----------

export async function listAllOrders(
  status?: string,
  page = 1,
  pageSize = 20,
): Promise<PageResponse<Order>> {
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
  if (status) params.set("status", status);
  return apiFetch(`/api/admin/orders?${params.toString()}`);
}

export async function getOrder(id: string): Promise<Order> {
  return apiFetch(`/api/orders/${id}`);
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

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

const AUTH_BASE = "/api/auth/admin";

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
  if (pathname === loginPath) return;
  const target = `${loginPath}?next=${encodeURIComponent(`${pathname}${window.location.search}`)}`;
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
    const error = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : undefined;
    const details =
      payload && typeof payload === "object" && "details" in payload && typeof payload.details === "string"
        ? payload.details
        : undefined;
    const message = error === "validation failed" && details
      ? `${error}: ${details}`
      : error ?? `Request failed (HTTP ${response.status})`;
    throw new ApiError(response.status, message);
  }

  return payload as T;
}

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

export type Restaurant = {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  phone: string;
  email: string | null;
  city: string;
  location: string;
  area: string;
  street: string;
  building_number: string | null;
  latitude: number | null;
  longitude: number | null;
  categories: RestaurantCategory[];
  created_at: string;
  updated_at: string;
};

export type RestaurantCategory = {
  id: string;
  name: string;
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
  if (query.q) params.set("q", query.q);
  if (query.city) params.set("city", query.city);
  if (query.all) params.set("all", "true");
  return apiFetch(`/api/restaurants?${params.toString()}`);
}

export async function listRestaurantCategories(): Promise<RestaurantCategory[]> {
  return apiFetch("/api/restaurant-categories");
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
  location?: string;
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
  email: string;
  password: string;
  name: string;
  phone: string;
  city: string;
  location: string;
  category_ids: string[];
  description?: string;
};

export async function createRestaurant(input: CreateRestaurantInput): Promise<Restaurant> {
  return apiFetch("/api/restaurants", {
    method: "POST",
    body: JSON.stringify(input),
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

// Typed client for the sator Go backend — admin side.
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

// ---------- session refresh (single-flight) ----------

// The access token lives 15 minutes, so a 401 usually just means it
// expired: refresh once and retry. Concurrent 401s share one in-flight
// refresh instead of racing each other.
let refreshPromise: Promise<void> | null = null;

function refreshAccessToken(): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await fetch(`${apiBaseUrl()}/api/auth/refresh`, {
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

// A 401 from /api/auth/login means invalid credentials, and retrying a
// failed refresh just loops — neither ever triggers a refresh.
function isRefreshable(path: string): boolean {
  return path !== "/api/auth/login" && path !== "/api/auth/refresh";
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

// What an admin may move an order to, from each status — mirrors the
// backend's orderTransitions map (admin targets are a superset, the
// transition map is the binding constraint). The backend enforces the
// same transitions; this only drives the UI.
export const ADMIN_NEXT_STATUSES: Record<string, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["picked_up"],
  picked_up: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function canAdminCancel(status: string): boolean {
  return status === "pending" || status === "confirmed";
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

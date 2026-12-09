/**
 * Shared API helper for the customer web app.
 *
 * Single source of truth for the backend base URL and the only way client
 * code talks to the API. Auth is cookie-based (HttpOnly access/refresh
 * cookies); no tokens are ever read from or written to JS storage.
 */

export const AUTH_CHANGED_EVENT = "sator:auth-changed";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message?: string) {
    super(message ?? `Request failed (HTTP ${status})`);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getApiBaseUrl(): string {
  const baseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error(
      "NEXT_PUBLIC_API_URL is not set. Set it to the Sator backend URL (for example https://satorgo.onrender.com).",
    );
  }
  return baseUrl;
}

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
};

export type ApiFetchOptions = RequestInit & {
  /**
   * When true (default) and the session cannot be refreshed, the browser is
   * redirected to /{locale}/login?next=<current path>. Pass false for silent
   * session checks (Navbar, login/signup guards) that handle 401 themselves.
   */
  redirectOnUnauthenticated?: boolean;
};

// Role-scoped auth endpoints: this app only ever talks to the customer
// auth namespace, so its cookies/session never collide with the restaurant
// or admin apps running in the same browser.
const AUTH_BASE = "/api/auth/customer";

const LOGIN_PATH = `${AUTH_BASE}/login`;
const REFRESH_PATH = `${AUTH_BASE}/refresh`;

/** A path that must never trigger a token refresh. */
function isAuthEndpoint(path: string): boolean {
  return path === LOGIN_PATH || path === REFRESH_PATH;
}

/** Locale segment from a pathname such as /en/cart or /ar/orders. */
export function getLocaleFromPath(pathname: string): string {
  const segment = pathname.split("/").filter(Boolean)[0];
  return segment === "ar" || segment === "en" ? segment : "en";
}

/**
 * Only accept a same-origin relative path as a post-login destination.
 * Returns "/" for anything missing, absolute, or protocol-relative.
 */
export function getSafeRedirectPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/";
  }
  return next;
}

/** Strip a leading /en or /ar locale prefix so next-intl can re-add it. */
export function stripLocalePrefix(path: string): string {
  const stripped = path.replace(/^\/(en|ar)(?=\/|$)/, "");
  return stripped === "" ? "/" : stripped;
}

export function dispatchAuthChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
  }
}

function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  const pathname = window.location.pathname;
  const locale = getLocaleFromPath(pathname);
  const next = encodeURIComponent(pathname + window.location.search);
  dispatchAuthChanged();
  // Full-page navigation: apiFetch runs outside React, so there is no
  // router here. An absolute URL keeps this a plain browser navigation.
  window.location.href = `${window.location.origin}/${locale}/login?next=${next}`;
}

/** Single-flight refresh: concurrent 401s share one in-flight request. */
let refreshPromise: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch(`${getApiBaseUrl()}${REFRESH_PATH}`, {
          method: "POST",
          credentials: "include",
        });
        return response.ok;
      } catch (error) {
        console.error("Failed to refresh session:", error);
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

function readErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  if ("error" in payload && typeof payload.error === "string") {
    return payload.error;
  }
  if ("message" in payload && typeof payload.message === "string") {
    return payload.message;
  }
  return null;
}

/**
 * Central fetch wrapper. Sends HttpOnly cookies, retries once after a
 * successful silent refresh on 401, and — unless disabled — redirects an
 * unauthenticated browser to the login page. A 403 throws an ApiError so
 * callers can show a "wrong account type" state instead of a raw error.
 *
 * Never triggers a refresh for the login or refresh endpoints themselves:
 * a 401 from login means invalid credentials.
 */
export async function apiFetch(
  path: string,
  init: ApiFetchOptions = {},
): Promise<Response> {
  const { redirectOnUnauthenticated = true, ...requestInit } = init;
  const url = `${getApiBaseUrl()}${path}`;

  const doFetch = () =>
    fetch(url, { ...requestInit, credentials: "include" });

  let response = await doFetch();

  if (response.status === 401 && !isAuthEndpoint(path)) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await doFetch();
    }
    if (response.status === 401) {
      if (redirectOnUnauthenticated) {
        redirectToLogin();
      }
      throw new ApiError(401, "Your session has expired. Please log in again.");
    }
    // Refresh succeeded but the retry came back non-401: fall through.
  }

  if (response.status === 403) {
    const payload: unknown = await response.json().catch(() => null);
    throw new ApiError(
      403,
      readErrorMessage(payload) ?? "This account cannot perform this action.",
    );
  }

  return response;
}

/** Parse a /me-style payload: { data: user } or { user }. */
function parseAuthUser(payload: unknown): AuthUser | null {
  if (!payload || typeof payload !== "object") return null;
  const container =
    "data" in payload
      ? payload.data
      : "user" in payload
        ? payload.user
        : null;
  if (!container || typeof container !== "object") return null;
  if (
    !("id" in container) ||
    typeof container.id !== "string" ||
    !("role" in container) ||
    typeof container.role !== "string"
  ) {
    return null;
  }
  return {
    id: container.id,
    name: "name" in container && typeof container.name === "string" ? container.name : "",
    email: "email" in container && typeof container.email === "string" ? container.email : "",
    phone: "phone" in container && typeof container.phone === "string" ? container.phone : "",
    role: container.role,
  };
}

/**
 * Fetch the current session user. Throws ApiError (401 when logged out,
 * 403 for a disabled/wrong-type account) — pass redirectOnUnauthenticated
 * false for silent checks.
 */
export async function getMe(
  options: { redirectOnUnauthenticated?: boolean } = {},
): Promise<AuthUser> {
  const response = await apiFetch(`${AUTH_BASE}/me`, {
    redirectOnUnauthenticated: options.redirectOnUnauthenticated ?? false,
  });
  if (!response.ok) {
    throw new ApiError(response.status, `Session check failed (HTTP ${response.status})`);
  }
  const payload: unknown = await response.json();
  const user = parseAuthUser(payload);
  if (!user) {
    throw new ApiError(response.status, "Session response has an invalid format");
  }
  return user;
}

/** Call the backend logout endpoint (clears the HttpOnly cookies). */
export async function logout(): Promise<Response> {
  return apiFetch(`${AUTH_BASE}/logout`, {
    method: "POST",
    redirectOnUnauthenticated: false,
  });
}

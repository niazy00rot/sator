// API client for the Sator backend. Mirrors the customer mobile app contract:
// base URL from EXPO_PUBLIC_API_URL, cookie auth (credentials: 'include'),
// no token is stored on the device.
//
// Central session handling:
// - On a 401 from an endpoint that requires a session, apiRequest tries
//   POST /api/auth/customer/refresh once (single-flight: concurrent 401s share one
//   refresh call) and retries the original request once. The backend access
//   token lives 15 minutes, so this refresh is what keeps a session alive.
// - If the refresh fails, the session is expired: listeners registered via
//   onSessionExpired are notified (the root auth guard redirects to /login).
// - A 403 from a non-auth endpoint is surfaced as a fixed "wrong account
//   type" message instead of the raw backend string.

function getApiBaseUrl() {
  const url = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!url) {
    throw new Error('Set EXPO_PUBLIC_API_URL to the backend API URL.');
  }
  return url;
}

function resolveUrl(path: string) {
  const baseUrl = getApiBaseUrl();
  const requestPath = baseUrl.endsWith('/api') && path.startsWith('/api/')
    ? path.slice(4)
    : path;
  return `${baseUrl}${requestPath}`;
}

// Endpoints that do not require a valid access token. A 401 from one of
// these must never trigger a refresh (a bad password is not an expired
// session, and refreshing just to log out is pointless).
const NO_REFRESH_PREFIXES = [
  '/api/auth/customer/login',
  '/api/auth/register',
  '/api/auth/customer/refresh',
  '/api/auth/customer/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
];

function isNoRefreshPath(path: string) {
  return NO_REFRESH_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}

type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function notifySessionExpired() {
  sessionExpiredListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A failing listener must never break the request that triggered it.
    }
  });
}

let refreshPromise: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  try {
    const response = await fetch(resolveUrl('/api/auth/customer/refresh'), {
      method: 'POST',
      credentials: 'include',
    });
    return response.ok;
  } catch {
    return false;
  }
}

// Single-flight refresh: every concurrent 401 shares one refresh call.
function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = doRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

const WRONG_ACCOUNT_MESSAGE =
  'This account type cannot use the customer app. Please log in with a customer account.';

async function doFetch<T>(path: string, options: RequestInit): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(resolveUrl(path), {
    ...options,
    credentials: 'include',
    headers,
  });

  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;
    if (response.status === 403 && !isNoRefreshPath(path)) {
      message = WRONG_ACCOUNT_MESSAGE;
    } else {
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
        // Some error responses have no JSON body.
      }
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

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  try {
    return await doFetch<T>(path, options);
  } catch (error) {
    if (getErrorStatus(error) !== 401 || isNoRefreshPath(path)) {
      throw error;
    }
    // Access token expired: refresh once, then retry the original request.
    const refreshed = await refreshSession();
    if (!refreshed) {
      notifySessionExpired();
      throw error;
    }
    try {
      return await doFetch<T>(path, options);
    } catch (retryError) {
      if (getErrorStatus(retryError) === 401) {
        notifySessionExpired();
      }
      throw retryError;
    }
  }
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
// Auth
// ---------------------------------------------------------------------------

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
};

export type LoginResponse = {
  message: string;
  user: UserProfile;
};

export type MeResponse = {
  message: string;
  data: UserProfile;
};

export async function login(email: string, password: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/api/auth/customer/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function register(
  name: string,
  email: string,
  phone: string,
  password: string,
): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, phone, password }),
  });
}

export async function logout(): Promise<void> {
  await apiRequest('/api/auth/customer/logout', { method: 'POST' });
}

export async function getMe(): Promise<UserProfile> {
  const payload = await apiRequest<MeResponse>('/api/auth/customer/me');
  return payload.data;
}

export async function forgotPassword(email: string): Promise<void> {
  await apiRequest('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await apiRequest('/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, new_password: newPassword }),
  });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await apiRequest('/api/auth/customer/change-password', {
    method: 'POST',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });
}

function getApiBaseUrl() {
  const url = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!url) {
    throw new Error('Set EXPO_PUBLIC_API_URL to the backend API URL.');
  }
  return url;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const requestPath = baseUrl.endsWith('/api') && path.startsWith('/api/')
    ? path.slice(4)
    : path;
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(`${baseUrl}${requestPath}`, {
    ...options,
    credentials: 'include',
    headers,
  });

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

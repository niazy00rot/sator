import createMiddleware from 'next-intl/middleware';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { routing } from './i18n/routing';
import { getApiBaseUrl } from './lib/api';

const intlMiddleware = createMiddleware(routing);

/**
 * Protected customer routes (under either locale prefix). Everything else
 * (/, /restaurants, /restaurants/[id]/menu, /login, /signup,
 * /forgot-password, ...) is public and gets no session check.
 */
const PROTECTED_SEGMENTS = new Set(["cart", "checkout", "orders", "profile"]);

const LOCALES = new Set(routing.locales);

function getLocale(pathname: string): string {
  const segment = pathname.split("/").filter(Boolean)[0];
  return segment && LOCALES.has(segment as (typeof routing.locales)[number])
    ? segment
    : routing.defaultLocale;
}

/** First path segment after the locale prefix, e.g. "cart" for /en/cart. */
function getFirstSegment(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  const first = segments[0];
  return first && LOCALES.has(first as (typeof routing.locales)[number])
    ? (segments[1] ?? "")
    : (first ?? "");
}

type MeCheck =
  | { status: "ok"; role: string }
  | { status: "unauthenticated" }
  | { status: "unknown" };

async function checkSession(request: NextRequest): Promise<MeCheck> {
  let apiBase: string;
  try {
    apiBase = getApiBaseUrl();
  } catch {
    // No backend configured: fail open, the client-side check is the
    // second layer.
    return { status: "unknown" };
  }

  try {
    const response = await fetch(`${apiBase}/api/auth/me`, {
      headers: { cookie: request.headers.get("cookie") ?? "" },
      cache: "no-store",
    });
    if (response.status === 401 || response.status === 403) {
      return { status: "unauthenticated" };
    }
    if (!response.ok) {
      // Backend error (e.g. 500): fail open, the client-side check remains.
      return { status: "unknown" };
    }
    const payload: unknown = await response.json().catch(() => null);
    const container =
      payload && typeof payload === "object" && "data" in payload
        ? payload.data
        : payload && typeof payload === "object" && "user" in payload
          ? payload.user
          : null;
    const role =
      container && typeof container === "object" && "role" in container
        ? container.role
        : null;
    return {
      status: "ok",
      role: typeof role === "string" ? role : "",
    };
  } catch {
    // Network error / backend down: let the request through.
    return { status: "unknown" };
  }
}

async function clearSession(request: NextRequest): Promise<void> {
  try {
    const apiBase = getApiBaseUrl();
    await fetch(`${apiBase}/api/auth/logout`, {
      method: "POST",
      headers: { cookie: request.headers.get("cookie") ?? "" },
      cache: "no-store",
    });
  } catch {
    // Logout failing must not block the redirect to login.
  }
}

export default async function proxy(request: NextRequest) {
  const intlResponse = intlMiddleware(request);
  // next-intl redirects (e.g. missing locale prefix): return as-is.
  if (intlResponse.headers.has("location")) {
    return intlResponse;
  }

  const { pathname, search } = request.nextUrl;
  if (!PROTECTED_SEGMENTS.has(getFirstSegment(pathname))) {
    return intlResponse;
  }

  const locale = getLocale(pathname);
  const originalPath = `${pathname}${search}`;
  const loginUrl = new URL(
    `/${locale}/login?next=${encodeURIComponent(originalPath)}`,
    request.url,
  );

  const session = await checkSession(request);
  if (session.status === "unknown") {
    return intlResponse;
  }
  if (session.status === "unauthenticated") {
    return NextResponse.redirect(loginUrl);
  }
  if (session.role.toLowerCase() !== "customer") {
    // Signed in with the wrong account type: clear the session first so
    // the stale cookies cannot leak into the customer app, then bounce
    // to login with an explanation.
    await clearSession(request);
    loginUrl.searchParams.set("reason", "wrong-role");
    return NextResponse.redirect(loginUrl);
  }

  return intlResponse;
}

export const config = {
  matcher: '/((?!api|trpc|_next|_vercel|.*\\..*).*)',
};

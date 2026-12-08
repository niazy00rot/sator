import createMiddleware from 'next-intl/middleware';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { routing } from './i18n/routing';

const intlMiddleware = createMiddleware(routing);

// URL paths that belong to the /(dashboard) route group (route groups do
// not appear in the URL, so these are the real first segments).
const DASHBOARD_PATHS = ['dashboard', 'orders', 'menu', 'profile'];

function splitLocale(pathname: string): { locale: string; rest: string[] } {
  const segments = pathname.split('/').filter(Boolean);
  const first = segments[0];
  if (first === 'en' || first === 'ar') {
    return { locale: first, rest: segments.slice(1) };
  }
  return { locale: 'en', rest: segments };
}

export default async function proxy(request: NextRequest) {
  const intlResponse = intlMiddleware(request);
  // next-intl redirects when the locale prefix is missing (e.g.
  // /dashboard -> /en/dashboard); let those through untouched.
  if (intlResponse.status >= 300 && intlResponse.status < 400) {
    return intlResponse;
  }

  const { pathname } = request.nextUrl;
  const { locale, rest } = splitLocale(pathname);
  if (!DASHBOARD_PATHS.includes(rest[0] ?? '')) {
    // Public routes (/login, /) get no session check.
    return intlResponse;
  }

  const loginUrl = new URL(`/${locale}/login`, request.url);
  loginUrl.searchParams.set('next', `${pathname}${request.nextUrl.search}`);

  const apiBase = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!apiBase) return intlResponse;

  const cookie = request.headers.get('cookie') ?? '';

  let me: Response;
  try {
    me = await fetch(`${apiBase}/api/auth/me`, { headers: { cookie } });
  } catch {
    // Backend unreachable: fail open. The client-side dashboard layout
    // check remains as the second layer.
    return intlResponse;
  }

  if (!me.ok) {
    return NextResponse.redirect(loginUrl);
  }

  const payload: unknown = await me.json().catch(() => null);
  const role =
    payload && typeof payload === 'object' && 'data' in payload &&
    payload.data && typeof payload.data === 'object' && 'role' in payload.data
      ? (payload.data as { role?: unknown }).role
      : undefined;

  if (role !== 'restaurant_owner') {
    // Wrong account type: clear the session server-side first, then send
    // the user to login so no half-open session is left behind.
    try {
      await fetch(`${apiBase}/api/auth/logout`, { method: 'POST', headers: { cookie } });
    } catch {
      // Best effort: the redirect to login happens regardless.
    }
    return NextResponse.redirect(loginUrl);
  }

  return intlResponse;
}

export const config = {
  matcher: '/((?!api|trpc|_next|_vercel|.*\\..*).*)',
};

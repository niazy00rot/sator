import createMiddleware from 'next-intl/middleware';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { routing } from './i18n/routing';

const intlMiddleware = createMiddleware(routing);

// (dashboard) routes live under a locale prefix: /en/dashboard, /ar/orders/...
const LOCALES = ['en', 'ar'] as const;

function splitLocale(pathname: string): { locale: string; rest: string } {
  const [, first, ...segments] = pathname.split('/');
  if ((LOCALES as readonly string[]).includes(first)) {
    return { locale: first, rest: `/${segments.join('/')}` };
  }
  return { locale: 'en', rest: pathname };
}

function loginRedirect(request: NextRequest, locale: string): NextResponse {
  const original = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const url = new URL(`/${locale}/login`, request.url);
  url.searchParams.set('next', original);
  return NextResponse.redirect(url);
}

export default async function proxy(request: NextRequest) {
  const intlResponse = intlMiddleware(request);
  // next-intl redirects (missing locale prefix) or rewrites: honour it and
  // don't run the auth check against the un-localized path.
  if (intlResponse.headers.has('location') || intlResponse.headers.has('x-middleware-rewrite')) {
    return intlResponse;
  }

  const { pathname } = request.nextUrl;
  const { locale, rest } = splitLocale(pathname);

  // Public routes: the login page and the root (which redirects to the
  // dashboard itself). Never guard /login — that would loop.
  if (rest === '/' || rest === '/login') {
    return intlResponse;
  }

  const apiBase = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!apiBase) {
    return intlResponse;
  }

  try {
    const meResponse = await fetch(`${apiBase}/api/auth/me`, {
      headers: { cookie: request.headers.get('cookie') ?? '' },
      cache: 'no-store',
    });
    if (!meResponse.ok) {
      return loginRedirect(request, locale);
    }
    const me = (await meResponse.json().catch(() => null)) as { role?: unknown } | null;
    if (!me || me.role !== 'admin') {
      // Wrong account type: clear the session server-side, then send the
      // user to login so they can switch accounts. Forward the backend's
      // Set-Cookie headers so the cookies are actually cleared in the
      // browser — discarding the response would leave them alive.
      const logoutResponse = await fetch(`${apiBase}/api/auth/logout`, {
        method: 'POST',
        headers: { cookie: request.headers.get('cookie') ?? '' },
        cache: 'no-store',
      }).catch(() => undefined);
      const redirect = loginRedirect(request, locale);
      for (const cookie of logoutResponse?.headers.getSetCookie() ?? []) {
        redirect.headers.append('set-cookie', cookie);
      }
      return redirect;
    }
  } catch {
    // Backend unreachable: fail open. The client-side layout check is the
    // second layer and will surface the failure.
    return intlResponse;
  }

  return intlResponse;
}

export const config = {
  matcher: '/((?!api|trpc|_next|_vercel|.*\\..*).*)',
};

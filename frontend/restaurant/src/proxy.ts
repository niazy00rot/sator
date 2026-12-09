import createMiddleware from 'next-intl/middleware';
import type { NextRequest } from 'next/server';
import { routing } from './i18n/routing';

const intlMiddleware = createMiddleware(routing);

// NOTE: there is deliberately NO server-side session check here.
//
// The auth cookies are HttpOnly cookies set by the API origin
// (sator-x41h.onrender.com). The browser only sends them to that origin,
// never to this Vercel origin — so a server-side GET /api/auth/restaurant/me here
// always sees an anonymous request and always 401s, bouncing every
// dashboard navigation back to login (that is what broke login on
// 2026-12-08). The client-side dashboard layout check is the guard:
// the browser DOES send the cookies to the API origin, so getMe()
// works there. A server-side guard would need the API on the same
// origin (e.g. Next.js rewrites proxying /api/* to the backend).
export default async function proxy(request: NextRequest) {
  return intlMiddleware(request);
}

export const config = {
  matcher: '/((?!api|trpc|_next|_vercel|.*\\..*).*)',
};

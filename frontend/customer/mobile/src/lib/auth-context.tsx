import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { router, usePathname, useRootNavigationState } from 'expo-router';

import {
  getErrorStatus,
  getMe,
  logout,
  onSessionExpired,
  type UserProfile,
} from './api';

export type SessionUser = UserProfile;

type AuthContextValue = {
  user: SessionUser | null;
  checking: boolean;
  checkSession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  checking: true,
  checkSession: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

const PROTECTED_PREFIXES = ['/cart', '/profile'];
const AUTH_ROUTES = ['/login', '/signup', '/forgot-password', '/reset-password'];

function isProtectedRoute(pathname: string) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isAuthRoute(pathname: string) {
  return AUTH_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checking, setChecking] = useState(true);
  const pathname = usePathname();
  const rootNavigationState = useRootNavigationState();
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const checkSession = useCallback(async () => {
    try {
      const me = await getMe();
      if (me.role !== 'customer') {
        // A valid session for another app (restaurant/admin/driver) is not
        // usable here: end it so it cannot leak into the customer UI.
        try {
          await logout();
        } catch {
          // Best-effort: the session may already be gone.
        }
        setUser(null);
        return;
      }
      setUser(me);
    } catch (error) {
      if (getErrorStatus(error) === 401) {
        setUser(null);
      }
      // Any other error (network, server down) leaves the previous state
      // alone: the guard must not log a user out because of a blip.
    }
  }, []);

  // Launch-time session check: verify the cookie jar actually holds a
  // session instead of assuming it does.
  const checkedOnceRef = useRef(false);
  useEffect(() => {
    if (checkedOnceRef.current) return;
    checkedOnceRef.current = true;
    void checkSession().finally(() => setChecking(false));
  }, [checkSession]);

  // A refresh that fails anywhere means the session is gone: drop local
  // state and send the user to log in (unless already on an auth screen,
  // where the screen itself explains what happened).
  useEffect(() => {
    return onSessionExpired(() => {
      setUser(null);
      if (!isAuthRoute(pathnameRef.current)) {
        router.replace('/login');
      }
    });
  }, []);

  // Root route guard: keep unauthenticated (or wrong-role) users out of
  // /cart and /profile, and keep signed-in customers out of /login and
  // /signup. Per-screen 401 handling remains as a backup.
  useEffect(() => {
    if (!rootNavigationState?.key || checking) return;
    if (isProtectedRoute(pathname) && !user) {
      router.replace('/login');
    } else if ((pathname === '/login' || pathname === '/signup') && user) {
      router.replace('/');
    }
  }, [pathname, user, checking, rootNavigationState?.key]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, checking, checkSession }),
    [user, checking, checkSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

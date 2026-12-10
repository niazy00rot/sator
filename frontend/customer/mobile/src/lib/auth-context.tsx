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
        try {
          await logout();
        } catch {
        }
        setUser(null);
        return;
      }
      setUser(me);
    } catch (error) {
      if (getErrorStatus(error) === 401) {
        setUser(null);
      }
    }
  }, []);

  const checkedOnceRef = useRef(false);
  useEffect(() => {
    if (checkedOnceRef.current) return;
    checkedOnceRef.current = true;
    void checkSession().finally(() => setChecking(false));
  }, [checkSession]);

  useEffect(() => {
    return onSessionExpired(() => {
      setUser(null);
      if (!isAuthRoute(pathnameRef.current)) {
        router.replace('/login');
      }
    });
  }, []);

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

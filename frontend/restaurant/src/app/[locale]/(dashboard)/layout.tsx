"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { useRouter } from "@/i18n/navigation";
import Sidebar from "@/components/layout/Sidebar";
import { RestaurantProvider } from "@/lib/restaurant-context";
import { ApiError, getMe, logout, type UserProfile } from "@/lib/api";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("common");
  const ta = useTranslations("auth.login");
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [error, setError] = useState("");
  const [notOwner, setNotOwner] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);

  // A 401 never reaches here as a plain error: apiFetch refreshes once
  // and redirects to /login?next=... when the session is really dead.
  useEffect(() => {
    let active = true;

    const checkAuth = async (silent: boolean) => {
      try {
        const me = await getMe();
        if (!active) return;
        if (me.role !== "restaurant_owner") {
          // Wrong account type: kill the session FIRST, then show the
          // notice, so no half-open session is left inside the dashboard.
          await logout().catch(() => undefined);
          if (!active) return;
          setUser(null);
          setNotOwner(true);
          return;
        }
        setUser(me);
        setNotOwner(false);
        setForbidden(false);
        setError("");
      } catch (caught) {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 403) {
          setForbidden(true);
          return;
        }
        if (!silent) {
          setError(caught instanceof Error ? caught.message : t("loadError"));
        }
      } finally {
        if (active) setIsChecking(false);
      }
    };

    // Initial check on mount.
    void checkAuth(false);

    // Re-validate when the tab regains focus (e.g. the session was ended
    // or the role changed in another tab). Navigation between dashboard
    // pages is covered by the central 401 handling in apiFetch (refresh,
    // then redirect to login) plus the server-side proxy guard on full
    // loads — usePathname() here would block static prerendering.
    const onFocus = () => {
      void checkAuth(true);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [t]);

  const handleSwitchAccount = async () => {
    setIsSwitching(true);
    await logout().catch(() => undefined);
    router.replace("/login");
  };

  if (isChecking) {
    return (
      <div className="grid min-h-screen place-items-center">
        <p className="text-sm font-bold text-[var(--foreground)]/60">{t("loading")}</p>
      </div>
    );
  }

  if (notOwner || forbidden) {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
          <p className="text-sm font-bold text-[var(--foreground)]">
            {forbidden ? ta("wrongAccountType") : ta("notOwner")}
          </p>
          <button
            type="button"
            disabled={isSwitching}
            onClick={() => void handleSwitchAccount()}
            className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {ta("switchAccount")}
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
          <p className="text-sm font-bold text-[var(--foreground)]">{error || t("loadError")}</p>
          <button
            type="button"
            onClick={() => router.replace("/login")}
            className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {t("goToLogin")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <RestaurantProvider user={user}>
      <Sidebar>{children}</Sidebar>
    </RestaurantProvider>
  );
}

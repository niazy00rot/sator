"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { useRouter } from "@/i18n/navigation";
import Sidebar from "@/components/layout/Sidebar";
import { AdminProvider, isForbidden, isUnauthorized } from "@/lib/admin-context";
import { getMe, logout, type UserProfile } from "@/lib/api";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("common");
  const ta = useTranslations("auth.login");
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [error, setError] = useState("");
  const [notAdmin, setNotAdmin] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  // Bumped by the retry button to re-run the auth check.
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    let active = true;

    const checkAuth = async () => {
      setIsChecking(true);
      setError("");
      setNotAdmin(false);
      setForbidden(false);
      try {
        const me = await getMe();
        if (!active) return;
        if (me.role !== "admin") {
          // Don't leave a live session inside a dashboard the account may
          // not use — same as the login page.
          await logout().catch(() => undefined);
          if (!active) return;
          setNotAdmin(true);
          return;
        }
        setUser(me);
      } catch (caught) {
        if (isUnauthorized(caught)) {
          router.replace("/login");
          return;
        }
        if (!active) return;
        if (isForbidden(caught)) {
          setForbidden(true);
          return;
        }
        setError(caught instanceof Error ? caught.message : t("loadError"));
      } finally {
        if (active) setIsChecking(false);
      }
    };

    void checkAuth();
    return () => {
      active = false;
    };
  }, [router, t, retryNonce]);

  // Wrong account type (or a 403 from /me): offer to log out and switch
  // accounts instead of surfacing the raw backend error. There is nothing
  // usable on this screen, so redirect even if the logout call itself
  // fails — the login page verifies the role again before entering.
  const handleSwitchAccount = async () => {
    setIsSwitching(true);
    try {
      await logout();
    } catch {
      // Fall through to login either way.
    } finally {
      router.replace("/login");
    }
  };

  if (isChecking) {
    return (
      <div className="grid min-h-screen place-items-center">
        <p className="text-sm font-bold text-[var(--foreground)]/60">{t("loading")}</p>
      </div>
    );
  }

  if (notAdmin || forbidden) {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
          <p className="text-sm font-bold text-[var(--foreground)]">
            {forbidden ? t("wrongAccountType") : ta("notAdmin")}
          </p>
          <button
            type="button"
            onClick={() => void handleSwitchAccount()}
            disabled={isSwitching}
            className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {t("switchAccount")}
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
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
            >
              {t("retry")}
            </button>
            <button
              type="button"
              onClick={() => router.replace("/login")}
              className="cursor-pointer rounded-full border border-[var(--foreground)]/10 px-5 py-2.5 text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]"
            >
              {t("goToLogin")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminProvider user={user}>
      <Sidebar>{children}</Sidebar>
    </AdminProvider>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

import { useRouter } from "@/i18n/navigation";
import Sidebar from "@/components/layout/Sidebar";
import { AdminProvider, isUnauthorized } from "@/lib/admin-context";
import { getMe, type UserProfile } from "@/lib/api";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("common");
  const ta = useTranslations("auth.login");
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [error, setError] = useState("");
  const [notAdmin, setNotAdmin] = useState(false);

  useEffect(() => {
    let active = true;

    const checkAuth = async () => {
      try {
        const me = await getMe();
        if (!active) return;
        if (me.role !== "admin") {
          setNotAdmin(true);
          return;
        }
        setUser(me);
      } catch (caught) {
        if (isUnauthorized(caught)) {
          router.replace("/login");
          return;
        }
        if (active) {
          setError(caught instanceof Error ? caught.message : t("loadError"));
        }
      } finally {
        if (active) setIsChecking(false);
      }
    };

    void checkAuth();
    return () => {
      active = false;
    };
  }, [router, t]);

  if (isChecking) {
    return (
      <div className="grid min-h-screen place-items-center">
        <p className="text-sm font-bold text-[var(--foreground)]/60">{t("loading")}</p>
      </div>
    );
  }

  if (notAdmin) {
    return (
      <div className="grid min-h-screen place-items-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
          <p className="text-sm font-bold text-[var(--foreground)]">{ta("notAdmin")}</p>
          <button
            type="button"
            onClick={() => router.replace("/login")}
            className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
          >
            {t("goToLogin")}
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
            className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
          >
            {t("goToLogin")}
          </button>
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

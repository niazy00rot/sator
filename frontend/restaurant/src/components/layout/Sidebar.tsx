"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  MdClose,
  MdDashboard,
  MdLogout,
  MdMenu,
  MdRestaurantMenu,
  MdReceiptLong,
  MdStore,
} from "react-icons/md";

import { Link, usePathname, useRouter } from "@/i18n/navigation";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import ThemeToggle from "@/components/shared/ThemeToggle";
import { useRestaurant } from "@/lib/restaurant-context";
import { logout } from "@/lib/api";
import { useState } from "react";

const SELECTED_RESTAURANT_KEY = "sator:selected-restaurant-id";

export default function Sidebar({ children }: { children: React.ReactNode }) {
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const pathname = usePathname();
  const router = useRouter();
  const { user, restaurants, selected, selectRestaurant } = useRestaurant();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);

  const navItems = [
    { href: "/dashboard", label: t("dashboard"), icon: MdDashboard },
    { href: "/orders", label: t("orders"), icon: MdReceiptLong },
    { href: "/menu", label: t("menu"), icon: MdRestaurantMenu },
    { href: "/profile", label: t("profile"), icon: MdStore },
  ];

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    setLogoutFailed(false);
    try {
      await logout();
      // Only after the server confirms the session is gone: clear the
      // per-account local state, then leave the dashboard.
      window.localStorage.removeItem(SELECTED_RESTAURANT_KEY);
      router.replace("/login");
    } catch {
      // The HttpOnly cookies are still alive, so the user is still logged
      // in: stay here and offer a retry instead of pretending to log out.
      setLogoutFailed(true);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const logoutError = logoutFailed ? (
    <div className="rounded-2xl bg-red-500/10 px-4 py-3">
      <p className="text-xs font-bold text-red-600">{t("logoutFailed")}</p>
      <button
        type="button"
        onClick={() => void handleLogout()}
        disabled={isLoggingOut}
        className="mt-2 cursor-pointer text-xs font-black text-red-600 underline disabled:opacity-60"
      >
        {tc("retry")}
      </button>
    </div>
  ) : null;

  const nav = (
    <nav aria-label={t("primaryNavigation")} className="flex flex-col gap-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMenuOpen(false)}
            className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-[14px] font-bold transition-colors ${
              isActive(item.href)
                ? "bg-[var(--primary-color)] text-white"
                : "text-[var(--foreground)]/70 hover:bg-[var(--surface-color)] hover:text-[var(--foreground)]"
            }`}
          >
            <Icon size={20} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e border-black/5 bg-[var(--background)] px-5 py-6 lg:flex dark:border-white/8">
        <Link href="/dashboard" className="flex items-center gap-2.5" aria-label="Sator home">
          <Image src="/logo.png" alt="Sator" width={130} height={40} priority />
        </Link>

        {restaurants.length > 1 && (
          <label className="mt-6 block">
            <span className="text-xs font-bold text-[var(--foreground)]/50">{t("restaurant")}</span>
            <select
              value={selected?.id ?? ""}
              onChange={(event) => selectRestaurant(event.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--surface-color)] px-3 py-2.5 text-sm font-bold text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {selected && (
          <p className="mt-6 truncate text-sm font-black text-[var(--foreground)]">
            {selected.name}
          </p>
        )}
        {user && (
          <p className="truncate text-xs text-[var(--foreground)]/50">{user.name}</p>
        )}

        <div className="mt-6">{nav}</div>

        <div className="mt-auto flex items-center gap-2 pt-6">
          <ThemeToggle />
          <LanguageSwitcher />
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={isLoggingOut}
            className="grid h-10 min-w-10 cursor-pointer place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:opacity-50"
            aria-label={t("logout")}
            title={t("logout")}
          >
            <MdLogout />
          </button>
        </div>
        {logoutError && <div className="mt-3">{logoutError}</div>}
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-[64px] items-center gap-3 border-b border-black/5 bg-[var(--background)]/90 px-4 backdrop-blur-xl lg:hidden dark:border-white/8">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="grid size-10 cursor-pointer place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)]"
            aria-label={menuOpen ? t("closeMenu") : t("openMenu")}
          >
            {menuOpen ? <MdClose size={20} /> : <MdMenu size={20} />}
          </button>
          <Link href="/dashboard" className="flex items-center" aria-label="Sator home">
            <Image src="/logo.png" alt="Sator" width={110} height={34} priority />
          </Link>
          <div className="ms-auto flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher />
          </div>
        </header>

        {menuOpen && (
          <div className="border-b border-black/5 bg-[var(--background)] px-4 py-4 lg:hidden dark:border-white/8">
            {selected && (
              <p className="mb-3 truncate text-sm font-black text-[var(--foreground)]">
                {selected.name}
              </p>
            )}
            {restaurants.length > 1 && (
              <label className="mb-4 block">
                <span className="text-xs font-bold text-[var(--foreground)]/50">{t("restaurant")}</span>
                <select
                  value={selected?.id ?? ""}
                  onChange={(event) => selectRestaurant(event.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--surface-color)] px-3 py-2.5 text-sm font-bold text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
                >
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {nav}
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={isLoggingOut}
              className="mt-4 flex w-full cursor-pointer items-center gap-3 rounded-full px-4 py-2.5 text-[14px] font-bold text-[var(--foreground)]/70 transition-colors hover:bg-[var(--surface-color)] disabled:opacity-50"
            >
              <MdLogout size={20} />
              {t("logout")}
            </button>
            {logoutError && <div className="mt-3">{logoutError}</div>}
          </div>
        )}

        <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

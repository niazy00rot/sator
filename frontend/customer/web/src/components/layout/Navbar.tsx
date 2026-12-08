"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { FaShoppingCart } from "react-icons/fa";
import { MdClose, MdMenu } from "react-icons/md";
import { CgProfile } from "react-icons/cg";


import { Link, usePathname, useRouter } from "@/i18n/navigation";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import ThemeToggle from "@/components/shared/ThemeToggle";
import {
  AUTH_CHANGED_EVENT,
  ApiError,
  apiFetch,
  dispatchAuthChanged,
  getMe,
  logout,
} from "@/lib/api";

const cartUpdatedEvent = "sator:cart-updated";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [isWrongAccountType, setIsWrongAccountType] = useState(false);
  const [cartItemCount, setCartItemCount] = useState(0);
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("nav");

  useEffect(() => {
    let active = true;

    const checkAuthentication = async () => {
      try {
        const user = await getMe({ redirectOnUnauthenticated: false });
        if (!active) return;
        if (user.role.toLowerCase() !== "customer") {
          // Signed in with the wrong account type: clear the session and
          // bounce to login with an explanation.
          setIsAuthenticated(false);
          setCartItemCount(0);
          try {
            await logout();
          } catch (error) {
            console.error("Failed to clear non-customer session:", error);
          }
          dispatchAuthChanged();
          router.replace("/login?reason=wrong-role");
          return;
        }
        setIsWrongAccountType(false);
        setIsAuthenticated(true);
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 403) {
          // Disabled account / forbidden: show the friendly banner
          // instead of a raw backend error.
          setIsWrongAccountType(true);
          setIsAuthenticated(false);
          setCartItemCount(0);
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          setIsAuthenticated(false);
          setCartItemCount(0);
          return;
        }
        console.error("Failed to check authentication status:", error);
      }
    };

    const handleAuthChange = () => {
      void checkAuthentication();
    };
    window.addEventListener(AUTH_CHANGED_EVENT, handleAuthChange);

    void checkAuthentication();
    return () => {
      active = false;
      window.removeEventListener(AUTH_CHANGED_EVENT, handleAuthChange);
    };
  }, [router]);

  useEffect(() => {
    if (isAuthenticated !== true) {
      return;
    }

    let active = true;
    const loadCartCount = async () => {
      try {
        const response = await apiFetch("/api/cart");

        if (response.status === 404) {
          if (active) setCartItemCount(0);
          return;
        }
        if (!response.ok) {
          throw new Error(`Cart request failed (HTTP ${response.status})`);
        }

        const cart: { items: { quantity: number }[] } = await response.json();
        if (active) {
          setCartItemCount(
            cart.items.reduce((total, item) => total + item.quantity, 0),
          );
        }
      } catch (error) {
        // 401s are redirected centrally by apiFetch; 403s surface the
        // wrong-account banner.
        if (error instanceof ApiError && error.status === 401) return;
        if (error instanceof ApiError && error.status === 403) {
          if (active) {
            setIsWrongAccountType(true);
            setIsAuthenticated(false);
            setCartItemCount(0);
          }
          return;
        }
        console.error("Failed to load cart count:", error);
      }
    };

    window.addEventListener(cartUpdatedEvent, loadCartCount);
    void loadCartCount();
    return () => {
      active = false;
      window.removeEventListener(cartUpdatedEvent, loadCartCount);
    };
  }, [isAuthenticated]);

  const handleSwitchAccount = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Failed to log out:", error);
    }
    dispatchAuthChanged();
    setIsWrongAccountType(false);
    setIsAuthenticated(false);
    setCartItemCount(0);
    router.replace("/login?reason=wrong-role");
  };

  const navItems = [
    { href: "/", label: t("home") },
    { href: "/restaurants", label: t("restaurants") },
    ...(isAuthenticated === true
      ? [{ href: "/orders", label: t("orders") }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-black/5 bg-[var(--background)]/90 backdrop-blur-xl dark:border-white/8">
      <div className="mx-auto flex h-[72px] max-w-[1180px] items-center gap-6 px-5 sm:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Sator home" onClick={() => setMenuOpen(false)} >
          <Image src="/logo.png" alt="Sator logo" width={130} height={40} priority />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-4 py-2 text-[14px] font-bold transition-colors ${
                  active
                    ? "bg-[var(--primary-color)] text-white"
                    : "text-[var(--foreground)]/65 hover:bg-[var(--surface-color)] hover:text-[var(--foreground)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ms-auto flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />

          {isAuthenticated === true ? (
            <>
              <Link
                href="/cart"
                aria-label={t("cart")}
                title={t("cart")}
                className="relative grid size-10 place-items-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]"
              >
                <FaShoppingCart  size={22} aria-hidden="true" />
                {cartItemCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -end-1 -top-1 grid min-h-5 min-w-5 place-items-center rounded-full bg-[var(--primary-color)] px-1 text-[10px] font-black text-white"
                  >
                    {cartItemCount > 99 ? "99+" : cartItemCount}
                  </span>
                )}
              </Link>
              <Link
                href="/profile"
                aria-label={t("profile")}
                title={t("profile")}
                className="hidden size-10 items-center justify-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] lg:flex"
              >
                <CgProfile size={26} aria-hidden="true" />
              </Link>
            </>
          ) : isAuthenticated === false ? (
            <>
              <Link
                href="/login"
                className="hidden h-10 items-center rounded-full border border-[var(--foreground)]/10 px-3.5 text-[13px] font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] lg:flex sm:px-5 cursor-pointer"
              >
                {t("login")}
              </Link>

              <Link
                href="/signup"
                className="hidden h-10 items-center rounded-full bg-[var(--foreground)] px-3.5 text-[13px] font-bold text-[var(--background)] transition-transform hover:-translate-y-0.5 lg:flex sm:px-5 cursor-pointer"
              >
                {t("signup")}
              </Link>
            </>
          ) : null}

          <button
            type="button"
            className="grid size-10 place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)] lg:hidden cursor-pointer"
            aria-label={menuOpen ? t("closeMenu") : t("openMenu")}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="relative grid size-[21px] place-items-center">
              <MdMenu
                size={21}
                aria-hidden="true"
                className={`absolute transition-all duration-300 ${
                  menuOpen
                    ? "rotate-90 scale-75 opacity-0"
                    : "rotate-0 scale-100 opacity-100"
                }`}
              />
              <MdClose
                size={21}
                aria-hidden="true"
                className={`absolute transition-all duration-300 ${
                  menuOpen
                    ? "rotate-0 scale-100 opacity-100"
                    : "-rotate-90 scale-75 opacity-0"
                }`}
              />
            </span>
          </button>
        </div>
      </div>

      {isWrongAccountType && (
        <div
          role="alert"
          className="border-t border-black/5 bg-amber-500/10 px-5 py-3 dark:border-white/8"
        >
          <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 sm:px-8">
            <p className="text-sm font-semibold text-[var(--foreground)]">
              {t("wrongAccountType")}
            </p>
            <button
              type="button"
              onClick={() => void handleSwitchAccount()}
              className="inline-flex h-9 items-center rounded-full bg-[var(--primary-color)] px-4 text-xs font-bold text-white"
            >
              {t("switchAccount")}
            </button>
          </div>
        </div>
      )}

      <nav
        className={`overflow-hidden border-t border-black/5 px-5 lg:hidden dark:border-white/8 ${
          menuOpen
            ? "max-h-[420px] pb-5 pt-3 opacity-100"
            : "max-h-0 pb-0 pt-0 opacity-0"
        } transition-all duration-300 ease-in-out`}
        aria-label="Mobile navigation"
      >
          <div className="mx-auto flex max-w-[1180px] flex-col gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`rounded-xl px-4 py-3 text-sm font-bold ${
                  (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href))
                    ? "bg-[var(--primary-color)] text-white"
                    : "text-[var(--foreground)] hover:bg-[var(--surface-color)]"
                }`}
              >
                {item.label}
              </Link>
            ))}
            {isAuthenticated === true ? (
              <>
                <Link
                  href="/cart"
                  onClick={() => setMenuOpen(false)}
                  className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-[var(--foreground)]/10 px-4 py-3 text-sm font-bold text-[var(--foreground)]"
                >
                  <FaShoppingCart  size={20} aria-hidden="true" />
                  {t("cart")}
                  {cartItemCount > 0 && (
                    <span className="grid min-h-5 min-w-5 place-items-center rounded-full bg-[var(--primary-color)] px-1 text-[10px] font-black text-white">
                      {cartItemCount > 99 ? "99+" : cartItemCount}
                    </span>
                  )}
                </Link>
                <Link
                  href="/profile"
                  onClick={() => setMenuOpen(false)}
                  className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-[var(--foreground)]/10 px-4 py-3 text-sm font-bold text-[var(--foreground)]"
                >
                  <CgProfile size={20} aria-hidden="true" />
                  {t("profile")}
                </Link>
              </>
            ) : isAuthenticated === false ? (
              <>
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="mt-2 rounded-xl border border-[var(--foreground)]/10 px-4 py-3 text-center text-sm font-bold text-[var(--foreground)]"
                >
                  {t("login")}
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMenuOpen(false)}
                  className="mt-2 rounded-xl bg-[var(--foreground)] px-4 py-3 text-center text-sm font-bold text-[var(--background)]"
                >
                  {t("signup")}
                </Link>
              </>
            ) : null}
          </div>
      </nav>

    </header>
  );
}

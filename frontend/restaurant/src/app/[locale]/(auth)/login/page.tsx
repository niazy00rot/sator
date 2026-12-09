"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  MdEmail,
  MdLock,
  MdVisibility,
  MdVisibilityOff,
} from "react-icons/md";

import { useRouter } from "@/i18n/navigation";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import ThemeToggle from "@/components/shared/ThemeToggle";
import { ApiError, getMe, login, logout, type UserProfile } from "@/lib/api";

type FormErrors = {
  email?: string;
  password?: string;
};

// Where to send the user after login: the ?next= param when it is a safe
// relative path inside this app, otherwise the dashboard. A leading locale
// segment is stripped because the router adds the current locale itself.
function safeNextPath(): string {
  if (typeof window === "undefined") return "/dashboard";
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  const stripped = next.replace(/^\/(en|ar)(?=\/|$)/, "");
  return stripped === "" ? "/dashboard" : stripped;
}

export default function LoginPage() {
  const t = useTranslations("auth.login");
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [errors, setErrors] = useState<FormErrors>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Already logged in as a restaurant owner? Skip the form and go where
  // the user was headed. A failed check just means "not logged in".
  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      try {
        const me = await getMe();
        if (!active) return;
        if (me.role === "restaurant_owner") {
          router.replace(safeNextPath());
        }
      } catch {
        // Not logged in (or session expired): stay on the login page.
        // apiFetch skips its login redirect when already on /login.
      } finally {
        if (active) setIsCheckingSession(false);
      }
    };
    void checkSession();
    return () => {
      active = false;
    };
  }, [router]);

  const validateForm = (formData: FormData): FormErrors => {
    const formErrors: FormErrors = {};

    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    if (!email) {
      formErrors.email = t("emailRequired");
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      formErrors.email = t("emailInvalid");
    }

    if (!password) {
      formErrors.password = t("passwordRequired");
    }

    return formErrors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);

    setError("");
    setSuccess("");

    const validationErrors = validateForm(formData);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsLoading(true);

    const email = String(formData.get("email")).trim();
    const password = String(formData.get("password"));

    try {
      await login(email, password);
      // The backend does not have a separate restaurant login: any account can
      // call /api/auth/restaurant/login, so verify the role before entering.
      let me: UserProfile;
      try {
        me = await getMe();
      } catch (caught) {
        // Login succeeded but the session cannot be verified (e.g. the
        // cookies were dropped): clear any half-open session before
        // showing the error instead of leaving the user half logged in.
        await logout().catch(() => undefined);
        throw caught;
      }
      if (me.role !== "restaurant_owner") {
        await logout().catch(() => undefined);
        setError(t("notOwner"));
        return;
      }
      setSuccess(t("success"));
      setErrors({});
      form.reset();
      setShowPassword(false);
      router.replace(safeNextPath());
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        setError(t("invalidCredentials"));
      } else {
        setError(caught instanceof Error ? caught.message : t("genericError"));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const inputClassName =
    "w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex h-[72px] w-full max-w-[1180px] items-center justify-between px-5 sm:px-8">
        <Image src="/logo.png" alt="Sator" width={130} height={40} priority />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1180px] flex-1 items-center gap-10 px-5 py-10 sm:px-8 lg:grid-cols-2">
        <section className="hidden lg:block">
          <p className="text-xs font-black tracking-[0.2em] text-[var(--primary-color)]">
            {t("eyebrow")}
          </p>
          <h1 className="mt-4 max-w-md text-4xl leading-[1.2] font-black text-[var(--foreground)]">
            {t("headline")}
          </h1>
          <p className="mt-4 max-w-md text-base leading-8 text-[var(--foreground)]/65">
            {t("description")}
          </p>
        </section>

        <section className="mx-auto w-full max-w-md rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 sm:p-8 dark:border-white/8">
          {isCheckingSession ? (
            <p className="py-10 text-center text-sm font-bold text-[var(--foreground)]/60">
              {t("checkingSession")}
            </p>
          ) : (
            <>
          <h2 className="text-2xl font-black text-[var(--foreground)]">{t("title")}</h2>
          <p className="mt-2 text-sm text-[var(--foreground)]/60">{t("welcome")}</p>

          <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
                {t("email")}
              </label>
              <div className="relative">
                <MdEmail className="absolute top-1/2 -translate-y-1/2 text-[var(--foreground)]/40 start-4" size={18} />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder={t("emailPlaceholder")}
                  className={`${inputClassName} ps-11`}
                />
              </div>
              {errors.email && <p className="mt-1.5 text-xs font-bold text-red-600">{errors.email}</p>}
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
                {t("password")}
              </label>
              <div className="relative">
                <MdLock className="absolute top-1/2 -translate-y-1/2 text-[var(--foreground)]/40 start-4" size={18} />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder={t("passwordPlaceholder")}
                  className={`${inputClassName} ps-11 pe-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                  className="absolute top-1/2 -translate-y-1/2 cursor-pointer text-[var(--foreground)]/40 end-3"
                >
                  {showPassword ? <MdVisibilityOff size={20} /> : <MdVisibility size={20} />}
                </button>
              </div>
              {errors.password && <p className="mt-1.5 text-xs font-bold text-red-600">{errors.password}</p>}
            </div>

            {error && (
              <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{error}</p>
            )}
            {success && (
              <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-600">{success}</p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full cursor-pointer rounded-full bg-[var(--primary-color)] py-3.5 text-sm font-black text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              {isLoading ? t("submitting") : t("submit")}
            </button>
          </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  MdEmail,
  MdLock,
  MdPerson,
  MdPhone,
  MdVisibility,
  MdVisibilityOff,
} from "react-icons/md";

import { Link, useRouter } from "@/i18n/navigation";
import {
  ApiError,
  apiFetch,
  dispatchAuthChanged,
  getMe,
  getSafeRedirectPath,
  logout,
  stripLocalePrefix,
} from "@/lib/api";

type FormErrors = {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
  terms?: string;
};

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const t = useTranslations("auth.signup");
  const router = useRouter();
  const searchParams = useSearchParams();

  // Destination requested before the redirect to signup (?next=), read
  // during render.
  const nextPath = stripLocalePrefix(
    getSafeRedirectPath(searchParams.get("next")),
  );

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Sign up | Sator";

    // Already signed in: go straight to the requested destination.
    let active = true;
    const checkSession = async () => {
      try {
        const user = await getMe({ redirectOnUnauthenticated: false });
        if (!active) return;
        if (user.role.toLowerCase() === "customer") {
          router.replace(nextPath);
          return;
        }
        // Signed in with the wrong account type: clear it.
        try {
          await logout();
        } catch (logoutError) {
          console.error("Failed to clear non-customer session:", logoutError);
        }
        dispatchAuthChanged();
        setError(t("customerOnlyError"));
      } catch (caughtError) {
        // 401 (logged out) is the normal case here; anything else is
        // logged and the signup form stays usable.
        if (
          caughtError instanceof ApiError &&
          caughtError.status !== 401
        ) {
          console.error("Failed to check session:", caughtError);
        }
      }
    };
    void checkSession();
    return () => {
      active = false;
    };
  }, [nextPath, router, t]);

  const validateForm = (formData: FormData): FormErrors => {
    const errors: FormErrors = {};

    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");
    const terms = formData.get("terms");

    if (!name) {
      errors.name = "Please enter your full name";
    } else if (name.length < 3) {
      errors.name = "Name must be at least 3 characters";
    }

    if (!email) {
      errors.email = "Please enter your email address";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Please enter a valid email address";
    }

    const normalizedPhone = phone.replace(/[\s()-]/g, "");

    if (!phone) {
      errors.phone = "Please enter your phone number";
    } else if (!/^\+?[0-9]{8,15}$/.test(normalizedPhone)) {
      errors.phone = "Please enter a valid phone number";
    }

    if (!password) {
      errors.password = "Please enter a password";
    } else if (password.length < 8) {
      errors.password = "Password must be at least 8 characters";
    }

    if (!confirmPassword) {
      errors.confirmPassword = t("passwordsDoNotMatch");
    } else if (password !== confirmPassword) {
      errors.confirmPassword = t("passwordsDoNotMatch");
    }

    if (!terms) {
      errors.terms = "You must agree to the terms and privacy policy";
    }

    return errors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);

    setError("");

    const validationErrors = validateForm(formData);

    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsLoading(true);

    const name = String(formData.get("name")).trim();
    const email = String(formData.get("email")).trim();
    const phone = String(formData.get("phone")).trim();
    const password = String(formData.get("password"));

    try {
      const response = await apiFetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          phone,
          password,
        }),
      });

      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : payload &&
                typeof payload === "object" &&
                "message" in payload &&
                typeof payload.message === "string"
              ? payload.message
              : `Registration failed (HTTP ${response.status})`;
        throw new Error(message);
      }

      const payload: unknown = await response.json();
      const user =
        payload && typeof payload === "object" && "user" in payload
          ? payload.user
          : null;
      const role =
        user && typeof user === "object" && "role" in user
          ? user.role
          : null;
      if (typeof role !== "string" || role.toLowerCase() !== "customer") {
        try {
          const logoutResponse = await logout();
          if (!logoutResponse.ok) {
            console.error(`Failed to clear non-customer session (HTTP ${logoutResponse.status})`);
          }
        } catch (logoutError) {
          console.error("Failed to clear non-customer session:", logoutError);
        }
        dispatchAuthChanged();
        setError(t("customerOnlyError"));
        return;
      }

      setErrors({});
      form.reset();
      setShowPassword(false);
      dispatchAuthChanged();
      router.replace(nextPath);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Something went wrong"
      );
    } finally {
      setIsLoading(false);
    }
  };

  const getFieldClass = (hasError: boolean) =>
    `flex h-14 items-center gap-3 rounded-2xl border ${
      hasError
        ? "border-red-500/70 ring-4 ring-red-500/5"
        : "border-[var(--foreground)]/10 focus-within:border-[var(--primary-color)] focus-within:ring-4 focus-within:ring-[var(--primary-color)]/10"
    } bg-[var(--surface-color)]/45 px-4 transition`;

  const getIconClass = (hasError: boolean) =>
    `shrink-0 ${
      hasError ? "text-red-500" : "text-[var(--foreground)]/45"
    }`;

  const inputClass =
    "min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--foreground)]/35";

  const renderFieldError = (
    field: keyof FormErrors,
    id: string
  ) => {
    const message = errors[field];

    if (!message) return null;

    return (
      <p
        id={id}
        className="mt-2 text-xs font-medium text-red-500"
      >
        {message}
      </p>
    );
  };

  return (
    <section className="grid min-h-dvh lg:grid-cols-[1.05fr_.95fr]">
      <div className="flex items-center justify-center px-5 py-28 sm:px-10 lg:px-16">
        <div className="w-full max-w-[460px]">
          <div className="mb-7">
            <p className="mb-2 text-sm font-black text-[var(--primary-color)]">
              {t("eyebrow")}
            </p>

            <h1 className="text-4xl font-black tracking-tight text-[var(--foreground)]">
              {t("title")}
            </h1>

            <p className="mt-3 text-sm leading-6 text-[var(--foreground)]/55">
              {t("description")}
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="grid gap-4"
          >
            {/* Name */}
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-[var(--foreground)]">
                {t("name")}
              </span>

              <span className={getFieldClass(Boolean(errors.name))}>
                <MdPerson
                  size={20}
                  className={getIconClass(Boolean(errors.name))}
                />

                <input
                  type="text"
                  name="name"
                  autoComplete="name"
                  placeholder={t("namePlaceholder")}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={
                    errors.name ? "name-error" : undefined
                  }
                  className={inputClass}
                />
              </span>

              {renderFieldError("name", "name-error")}
            </label>

            {/* Email and Phone */}
            <div className="grid gap-4 sm:grid-cols-2">
              {/* Email */}
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-[var(--foreground)]">
                  {t("email")}
                </span>

                <span className={getFieldClass(Boolean(errors.email))}>
                  <MdEmail
                    size={20}
                    className={getIconClass(Boolean(errors.email))}
                  />

                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder={t("emailPlaceholder")}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={
                      errors.email ? "email-error" : undefined
                    }
                    className={inputClass}
                  />
                </span>

                {renderFieldError("email", "email-error")}
              </label>

              {/* Phone */}
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-[var(--foreground)]">
                  {t("phone")}
                </span>

                <span className={getFieldClass(Boolean(errors.phone))}>
                  <MdPhone
                    size={20}
                    className={getIconClass(Boolean(errors.phone))}
                  />

                  <input
                    type="tel"
                    name="phone"
                    autoComplete="tel"
                    placeholder={t("phonePlaceholder")}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={
                      errors.phone ? "phone-error" : undefined
                    }
                    className={inputClass}
                  />
                </span>

                {renderFieldError("phone", "phone-error")}
              </label>
            </div>

            {/* Password */}
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-[var(--foreground)]">
                {t("password")}
              </span>

              <span className={getFieldClass(Boolean(errors.password))}>
                <MdLock
                  size={20}
                  className={getIconClass(Boolean(errors.password))}
                />

                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="new-password"
                  placeholder={t("passwordPlaceholder")}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password ? "password-error" : undefined
                  }
                  className={inputClass}
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((visible) => !visible)
                  }
                  className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--foreground)]/55 transition hover:bg-[var(--surface-color)] hover:text-[var(--foreground)]"
                  aria-label={
                    showPassword
                      ? t("hidePassword")
                      : t("showPassword")
                  }
                >
                  {showPassword ? (
                    <MdVisibilityOff size={20} />
                  ) : (
                    <MdVisibility size={20} />
                  )}
                </button>
              </span>

              {renderFieldError("password", "password-error")}
            </label>

            {/* Confirm Password */}
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-[var(--foreground)]">
                {t("confirmPassword")}
              </span>

              <span className={getFieldClass(Boolean(errors.confirmPassword))}>
                <MdLock
                  size={20}
                  className={getIconClass(Boolean(errors.confirmPassword))}
                />

                <input
                  type={showPassword ? "text" : "password"}
                  name="confirmPassword"
                  autoComplete="new-password"
                  placeholder={t("confirmPasswordPlaceholder")}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={
                    errors.confirmPassword ? "confirm-password-error" : undefined
                  }
                  className={inputClass}
                />
              </span>

              {renderFieldError("confirmPassword", "confirm-password-error")}
            </label>

            {/* Terms and Privacy */}
            <div>
              <div className="flex items-start gap-3 text-xs leading-5 text-[var(--foreground)]/60">
                <input
                  type="checkbox"
                  name="terms"
                  id="terms"
                  aria-invalid={Boolean(errors.terms)}
                  aria-describedby={
                    errors.terms ? "terms-error" : undefined
                  }
                  className="mt-1 size-4 accent-[var(--primary-color)]"
                />

                <label htmlFor="terms" className="flex-1">
                  {t("agree")}{" "}
                  <Link
                    href="/terms"
                    className="font-bold transition-colors hover:text-[var(--primary-hover)]"
                  >
                    {t("terms")}
                  </Link>{" "}
                  {t("and")}{" "}
                  <Link
                    href="/privacy"
                    className="font-bold transition-colors hover:text-[var(--primary-hover)]"
                  >
                    {t("privacy")}
                  </Link>
                  .
                </label>
              </div>

              {renderFieldError("terms", "terms-error")}
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading}
              className="mt-1 h-14 w-full cursor-pointer rounded-2xl bg-[var(--primary-color)] text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading
                ? "Creating account..."
                : t("submit")}
            </button>
          </form>

          {/* Backend Error */}
          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-3 rounded-2xl border border-red-500/15 bg-red-500/5 px-4 py-3"
            >
              <span className="mt-0.5 font-bold text-red-500">
                !
              </span>

              <p className="text-sm leading-6 text-red-500">
                {error}
              </p>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-[var(--foreground)]/65">
            {t("loginPrompt")}{" "}
            <Link
              href="/login"
              className="font-black text-[var(--primary-color)] hover:text-[var(--primary-hover)]"
            >
              {t("loginLink")}
            </Link>
          </p>
        </div>
      </div>

      {/* Visual Side */}
      <div className="relative hidden overflow-hidden bg-[var(--primary-color)] lg:block">
        <div className="absolute -end-24 -top-24 size-72 rounded-full border-[50px] border-white/10" />

        <div className="absolute -bottom-32 -start-20 size-96 rounded-full bg-[#ff7a38]/25" />

        <div className="absolute bottom-[12%] end-[10%] w-[80%] text-end">
          <div className="mb-8 flex items-center justify-end gap-3 text-white/80">
            <span className="text-sm font-bold tracking-[.18em]">
              {t("visualEyebrow")}
            </span>

            <span className="h-px w-12 bg-white/50" />
          </div>

          <h2 className="text-5xl font-black leading-[1.12] text-white">
            {t("visualTitle")}
          </h2>

          <p className="ms-auto mt-5 max-w-md text-lg leading-8 text-white/75">
            {t("visualDescription")}
          </p>
        </div>
      </div>
    </section>
  );
}

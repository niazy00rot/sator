"use client";

import { FormEvent, useState } from "react";
import { useTranslations } from "next-intl";
import { MdEmail } from "react-icons/md";

import { Link } from "@/i18n/navigation";
import { apiFetch } from "@/lib/api";

export default function ForgotPasswordPage() {
  const t = useTranslations("auth.login");
  const [email, setEmail] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const address = email.trim();
    if (!address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      return;
    }

    setIsSending(true);
    try {
      // Never reveal whether the email exists: the generic message is
      // shown whatever the backend answers (even on failure).
      await apiFetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: address }),
        redirectOnUnauthenticated: false,
      }).catch(() => null);
    } finally {
      setIsSent(true);
      setIsSending(false);
    }
  };

  return (
    <section className="flex min-h-dvh items-center justify-center px-5 py-28">
      <div className="w-full max-w-[430px] rounded-3xl border border-[var(--foreground)]/10 bg-[var(--surface-color)]/45 p-8 text-center shadow-xl shadow-black/5">
        <h1 className="text-3xl font-black text-[var(--foreground)]">
          {t("forgot")}
        </h1>
        <p className="mt-4 text-sm leading-6 text-[var(--foreground)]/65">
          {t("forgotDescription")}
        </p>

        {isSent ? (
          <p
            role="status"
            className="mt-6 rounded-2xl bg-green-500/10 px-4 py-3 text-sm leading-6 text-green-700 dark:text-green-500"
          >
            {t("forgotSent")}
          </p>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4 text-start">
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-[var(--foreground)]">
                {t("email")}
              </span>
              <span className="flex h-14 items-center gap-3 rounded-2xl border border-[var(--foreground)]/10 bg-[var(--surface-color)]/45 px-4 transition focus-within:border-[var(--primary-color)] focus-within:ring-4 focus-within:ring-[var(--primary-color)]/10">
                <MdEmail
                  size={20}
                  className="shrink-0 text-[var(--foreground)]/45"
                />
                <input
                  type="email"
                  name="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  placeholder={t("emailPlaceholder")}
                  required
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--foreground)]/35"
                />
              </span>
            </label>
            <button
              type="submit"
              disabled={isSending || !email.trim()}
              className="h-14 w-full cursor-pointer rounded-2xl bg-[var(--primary-color)] text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSending ? t("forgotSending") : t("forgotSubmit")}
            </button>
          </form>
        )}

        <Link
          href="/login"
          className="mt-7 inline-flex h-12 items-center justify-center rounded-xl bg-[var(--primary-color)] px-6 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
        >
          {t("backToLogin")}
        </Link>
      </div>
    </section>
  );
}

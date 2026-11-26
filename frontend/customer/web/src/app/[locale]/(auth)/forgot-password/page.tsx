import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";

export default function ForgotPasswordPage() {
  const t = useTranslations("auth.login");

  return (
    <section className="flex min-h-dvh items-center justify-center px-5 py-28">
      <div className="w-full max-w-[430px] rounded-3xl border border-[var(--foreground)]/10 bg-[var(--surface-color)]/45 p-8 text-center shadow-xl shadow-black/5">
        <h1 className="text-3xl font-black text-[var(--foreground)]">
          {t("forgot")}
        </h1>
        <p className="mt-4 text-sm leading-6 text-[var(--foreground)]/65">
          {t("forgotDescription")}
        </p>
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

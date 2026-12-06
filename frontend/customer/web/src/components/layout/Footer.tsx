import Image from "next/image";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";

export default function Footer() {
  const t = useTranslations("footer");

  return (
    <footer className="mt-auto bg-[#24201C] text-[#F5F0E8]">
      <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr] md:py-14">
        <div className="max-w-sm">
          <Link href="/" aria-label={t("homeLink")} className="inline-flex">
            <Image
              src="/logo.png"
              alt="Sator"
              width={130}
              height={40}
              className="brightness-0 invert"
            />
          </Link>
          <p className="mt-5 text-sm leading-7 text-[#F5F0E8]/65">
            {t("description")}
          </p>
        </div>

        <nav aria-label={t("navigationTitle")}>
          <h2 className="text-sm font-black text-white">
            {t("navigationTitle")}
          </h2>
          <ul className="mt-4 space-y-3">
            <li>
              <Link
                href="/"
                className="text-sm text-[#F5F0E8]/65 transition-colors hover:text-[var(--primary-color)]"
              >
                {t("home")}
              </Link>
            </li>
            <li>
              <Link
                href="/restaurants"
                className="text-sm text-[#F5F0E8]/65 transition-colors hover:text-[var(--primary-color)]"
              >
                {t("restaurants")}
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label={t("legalTitle")}>
          <h2 className="text-sm font-black text-white">{t("legalTitle")}</h2>
          <ul className="mt-4 space-y-3">
            <li>
              <Link
                href="/terms"
                className="text-sm text-[#F5F0E8]/65 transition-colors hover:text-[var(--primary-color)]"
              >
                {t("terms")}
              </Link>
            </li>
            <li>
              <Link
                href="/privacy"
                className="text-sm text-[#F5F0E8]/65 transition-colors hover:text-[var(--primary-color)]"
              >
                {t("privacy")}
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-2 px-5 py-5 text-xs text-[#F5F0E8]/50 sm:px-8 sm:flex-row sm:items-center sm:justify-between">
          <p>{t("copyright", { year: new Date().getFullYear() })}</p>
          <p>{t("madeForFoodLovers")}</p>
        </div>
      </div>
    </footer>
  );
}
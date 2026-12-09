"use client";

import {
  MdDirectionsBike,
  MdPeople,
  MdReceiptLong,
  MdStore,
} from "react-icons/md";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

const sections = [
  { href: "/restaurants", label: "restaurants", icon: MdStore },
  { href: "/orders", label: "orders", icon: MdReceiptLong },
  { href: "/customers", label: "customers", icon: MdPeople },
  { href: "/drivers", label: "drivers", icon: MdDirectionsBike },
];

export default function DashboardPage() {
  const t = useTranslations("nav");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">
        {t("dashboard")}
      </h1>
      <nav aria-label={t("primaryNavigation")} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sections.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex min-h-40 flex-col justify-between rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 transition-colors hover:border-[var(--primary-color)]/50 dark:border-white/8"
          >
            <Icon size={30} className="text-[var(--primary-color)]" />
            <span className="text-lg font-black text-[var(--foreground)] group-hover:text-[var(--primary-color)]">
              {t(label)}
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

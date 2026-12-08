"use client";

import { useTranslations } from "next-intl";

const ORDER_STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  confirmed: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  preparing: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  ready: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  picked_up: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  delivered: "bg-green-600/15 text-green-700 dark:text-green-300",
  cancelled: "bg-red-500/15 text-red-700 dark:text-red-300",
};

export default function OrderStatusBadge({ status }: { status: string }) {
  const t = useTranslations("orders.statuses");
  const style = ORDER_STATUS_STYLES[status] ?? "bg-black/10 text-[var(--foreground)]";
  const labels: Record<string, string> = {
    pending: t("pending"),
    confirmed: t("confirmed"),
    preparing: t("preparing"),
    ready: t("ready"),
    picked_up: t("picked_up"),
    delivered: t("delivered"),
    cancelled: t("cancelled"),
  };

  return (
    <span className={`inline-block rounded-full px-3 py-1 text-xs font-black ${style}`}>
      {labels[status] ?? status}
    </span>
  );
}

"use client";

import { useTranslations } from "next-intl";

const ORDER_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  ASSIGNED: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  PICKED_UP: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  DELIVERED: "bg-green-600/15 text-green-700 dark:text-green-300",
  CANCELLED: "bg-red-500/15 text-red-700 dark:text-red-300",
};

export default function OrderStatusBadge({ status }: { status: string }) {
  const t = useTranslations("orders.statuses");
  const style = ORDER_STATUS_STYLES[status] ?? "bg-black/10 text-[var(--foreground)]";
  const labels: Record<string, string> = {
    PENDING: t("PENDING"),
    ASSIGNED: t("ASSIGNED"),
    PICKED_UP: t("PICKED_UP"),
    DELIVERED: t("DELIVERED"),
    CANCELLED: t("CANCELLED"),
  };

  return (
    <span className={`inline-block rounded-full px-3 py-1 text-xs font-black ${style}`}>
      {labels[status] ?? status}
    </span>
  );
}

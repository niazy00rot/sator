"use client";

import { useTranslations } from "next-intl";

const RESTAURANT_STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  rejected: "bg-red-500/15 text-red-700 dark:text-red-300",
  suspended: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300",
};

export default function RestaurantStatusBadge({ status }: { status: string }) {
  const t = useTranslations("restaurants.statuses");
  const style = RESTAURANT_STATUS_STYLES[status] ?? "bg-black/10 text-[var(--foreground)]";
  const labels: Record<string, string> = {
    pending: t("pending"),
    approved: t("approved"),
    rejected: t("rejected"),
    suspended: t("suspended"),
  };

  return (
    <span className={`inline-block rounded-full px-3 py-1 text-xs font-black ${style}`}>
      {labels[status] ?? status}
    </span>
  );
}

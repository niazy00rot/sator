"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  MdCategory,
  MdDirectionsBike,
  MdReceiptLong,
  MdStore,
  MdTrendingUp,
} from "react-icons/md";

import { Link } from "@/i18n/navigation";
import { isToday } from "@/lib/format";
import { listAllOrders, listRestaurants, type Order } from "@/lib/api";
import { formatDateTime, formatPrice } from "@/lib/format";
import OrderStatusBadge from "@/components/shared/OrderStatusBadge";

const ACTIVE_STATUSES = ["pending", "confirmed", "preparing", "ready", "picked_up"];

export default function DashboardPage() {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const locale = useLocale();

  const [orders, setOrders] = useState<Order[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [totalRestaurants, setTotalRestaurants] = useState(0);
  const [pendingRestaurants, setPendingRestaurants] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const load = async () => {
      setIsLoading(true);
      setError("");
      try {
        // The backend has no dashboard-stats endpoint: totals come from
        // the paginated list endpoints (totals are exact; the revenue and
        // today/active breakdowns cover the most recent 100 orders).
        const [ordersPage, restaurantsPage, pendingPage] = await Promise.all([
          listAllOrders(undefined, 1, 100),
          listRestaurants({ all: true, pageSize: 100 }),
          listRestaurants({ status: "pending", all: true, pageSize: 100 }),
        ]);
        if (!active) return;
        setOrders(ordersPage.items);
        setTotalOrders(ordersPage.total);
        setTotalRestaurants(restaurantsPage.total);
        setPendingRestaurants(pendingPage.total);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : tc("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [tc]);

  const todayOrders = orders.filter((o) => isToday(o.created_at));
  const activeOrders = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const revenue = orders
    .filter((o) => o.status === "delivered")
    .reduce((sum, o) => sum + o.total, 0);
  const recentOrders = orders.slice(0, 5);

  const stats = [
    { label: t("totalRestaurants"), value: totalRestaurants, icon: MdStore },
    { label: t("pendingApprovals"), value: pendingRestaurants, icon: MdStore },
    { label: t("totalOrders"), value: totalOrders, icon: MdReceiptLong },
    { label: t("todayOrders"), value: todayOrders.length, icon: MdTrendingUp },
    { label: t("activeOrders"), value: activeOrders.length, icon: MdReceiptLong },
    { label: t("revenue"), value: `${revenue.toFixed(2)} ${tc("currency")}`, icon: MdTrendingUp },
  ];

  if (isLoading) {
    return <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>;
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
        <p className="text-sm font-bold text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-sm text-[var(--foreground)]/60">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 dark:border-white/8"
            >
              <Icon size={22} className="text-[var(--primary-color)]" />
              <p className="mt-3 text-2xl font-black text-[var(--foreground)]">{stat.value}</p>
              <p className="mt-1 text-xs font-bold text-[var(--foreground)]/60">{stat.label}</p>
            </div>
          );
        })}
      </div>

      {pendingRestaurants > 0 && (
        <Link
          href="/restaurants?status=pending"
          className="block rounded-3xl border border-amber-500/30 bg-amber-500/10 px-5 py-4 text-sm font-bold text-amber-700 transition-colors hover:border-amber-500/60 dark:text-amber-300"
        >
          {t("pendingApprovalsCallout", { count: pendingRestaurants })}
        </Link>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black text-[var(--foreground)]">{t("recentOrders")}</h2>
            <Link
              href="/orders"
              className="text-sm font-bold text-[var(--primary-color)] hover:underline"
            >
              {t("viewAllOrders")}
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--foreground)]/60">{tc("noResults")}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {recentOrders.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black text-[var(--foreground)]">
                        #{order.id.slice(0, 8)} — {formatPrice(order.total, tc("currency"))}
                      </p>
                      <p className="text-xs text-[var(--foreground)]/50">
                        {formatDateTime(order.created_at, locale)}
                      </p>
                    </div>
                    <OrderStatusBadge status={order.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
          <h2 className="text-lg font-black text-[var(--foreground)]">{t("quickLinks")}</h2>
          <div className="mt-4 space-y-3">
            <Link
              href="/restaurants"
              className="flex items-center gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
            >
              <MdStore size={20} className="text-[var(--primary-color)]" />
              {t("manageRestaurants")}
            </Link>
            <Link
              href="/orders"
              className="flex items-center gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
            >
              <MdReceiptLong size={20} className="text-[var(--primary-color)]" />
              {t("manageOrders")}
            </Link>
            <Link
              href="/drivers"
              className="flex items-center gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
            >
              <MdDirectionsBike size={20} className="text-[var(--primary-color)]" />
              {t("viewDrivers")}
            </Link>
            <Link
              href="/categories"
              className="flex items-center gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
            >
              <MdCategory size={20} className="text-[var(--primary-color)]" />
              {t("manageCategories")}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

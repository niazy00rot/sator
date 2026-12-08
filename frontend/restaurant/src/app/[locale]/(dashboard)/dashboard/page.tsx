"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdReceiptLong, MdRestaurantMenu, MdStore, MdTrendingUp } from "react-icons/md";

import { Link } from "@/i18n/navigation";
import { useRestaurant } from "@/lib/restaurant-context";
import { ApiError, listRestaurantOrders, setRestaurantOpen, type Order } from "@/lib/api";
import { formatDateTime, formatPrice, isToday } from "@/lib/format";
import OrderStatusBadge from "@/components/shared/OrderStatusBadge";

const ACTIVE_STATUSES = ["pending", "confirmed", "preparing", "ready", "picked_up"];

export default function DashboardPage() {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { selected, isLoading: isLoadingRestaurants, error: restaurantsError, refreshRestaurants } = useRestaurant();

  const [orders, setOrders] = useState<Order[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [isTogglingOpen, setIsTogglingOpen] = useState(false);
  const [toggleError, setToggleError] = useState("");

  useEffect(() => {
    let active = true;

    const loadOrders = async () => {
      setIsLoadingOrders(true);
      setOrdersError("");
      try {
        // Stats are computed from these orders, so load every page:
        // the first page alone (100 orders) would undercount today /
        // active orders and revenue once the restaurant has more than 100.
        const all: Order[] = [];
        let pageNumber = 1;
        let totalCount = 0;
        do {
          const page = await listRestaurantOrders(undefined, pageNumber, 100, selected?.id);
          totalCount = page.total;
          all.push(...page.items);
          pageNumber += 1;
          if (page.items.length === 0) break;
        } while (all.length < totalCount && pageNumber <= 20);
        if (active) {
          setOrders(all);
          setTotalOrders(totalCount);
        }
      } catch (caught) {
        if (active) {
          setOrdersError(caught instanceof Error ? caught.message : tc("loadError"));
        }
      } finally {
        if (active) setIsLoadingOrders(false);
      }
    };

    void loadOrders();
    return () => {
      active = false;
    };
  }, [t, tc, selected?.id]);

  const todayOrders = orders.filter((o) => isToday(o.created_at));
  const activeOrders = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const revenue = orders
    .filter((o) => o.status === "delivered")
    .reduce((sum, o) => sum + o.total, 0);
  const recentOrders = orders.slice(0, 5);

  const handleToggleOpen = async () => {
    if (!selected) return;
    setIsTogglingOpen(true);
    setToggleError("");
    try {
      await setRestaurantOpen(selected.id, !selected.is_open);
      await refreshRestaurants();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        setToggleError(t("notApprovedWarning"));
      } else {
        setToggleError(caught instanceof Error ? caught.message : tc("loadError"));
      }
    } finally {
      setIsTogglingOpen(false);
    }
  };

  const stats = [
    { label: t("totalOrders"), value: totalOrders, icon: MdReceiptLong },
    { label: t("todayOrders"), value: todayOrders.length, icon: MdTrendingUp },
    { label: t("activeOrders"), value: activeOrders.length, icon: MdReceiptLong },
    { label: t("revenue"), value: `${revenue.toFixed(2)} ${tc("currency")}`, icon: MdTrendingUp },
  ];

  if (isLoadingRestaurants) {
    return <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>;
  }

  if (restaurantsError) {
    return (
      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
        <p className="text-sm font-bold text-[var(--foreground)]">{restaurantsError}</p>
        <button
          type="button"
          onClick={() => void refreshRestaurants()}
          className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
        >
          {tc("retry")}
        </button>
      </div>
    );
  }

  if (!selected) {
    return (
      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
        <MdStore size={40} className="mx-auto text-[var(--primary-color)]" />
        <h1 className="mt-4 text-xl font-black text-[var(--foreground)]">{t("noRestaurant")}</h1>
        <p className="mt-2 text-sm leading-7 text-[var(--foreground)]/60">{t("noRestaurantDescription")}</p>
        <Link
          href="/profile"
          className="mt-6 inline-block rounded-full bg-[var(--primary-color)] px-6 py-3 text-sm font-black text-white transition-colors hover:bg-[var(--primary-hover)]"
        >
          {t("createRestaurant")}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{t("title")}</h1>
          <p className="mt-1 text-sm text-[var(--foreground)]/60">
            {selected.name} — {t("subtitle")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-black ${
              selected.is_open
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-black/10 text-[var(--foreground)]/70"
            }`}
          >
            {selected.is_open ? t("openNow") : t("closed")}
          </span>
          <button
            type="button"
            onClick={() => void handleToggleOpen()}
            disabled={isTogglingOpen}
            className="cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {selected.is_open ? t("closeRestaurant") : t("openRestaurant")}
          </button>
        </div>
      </div>

      {toggleError && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{toggleError}</p>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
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

          {isLoadingOrders ? (
            <p className="mt-4 text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>
          ) : ordersError ? (
            <p className="mt-4 text-sm font-bold text-red-600">{ordersError}</p>
          ) : recentOrders.length === 0 ? (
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
              href="/orders"
              className="flex items-center gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
            >
              <MdReceiptLong size={20} className="text-[var(--primary-color)]" />
              {t("manageOrders")}
            </Link>
            <Link
              href="/menu"
              className="flex items-center gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
            >
              <MdRestaurantMenu size={20} className="text-[var(--primary-color)]" />
              {t("manageMenu")}
            </Link>
            <Link
              href="/profile"
              className="flex items-center gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
            >
              <MdStore size={20} className="text-[var(--primary-color)]" />
              {t("editProfile")}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

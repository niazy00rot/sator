"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdChevronLeft, MdChevronRight } from "react-icons/md";

import { Link } from "@/i18n/navigation";
import { useRestaurant } from "@/lib/restaurant-context";
import { listRestaurantOrders, ORDER_STATUSES, type Order } from "@/lib/api";
import { formatDateTime, formatPrice } from "@/lib/format";
import OrderStatusBadge from "@/components/shared/OrderStatusBadge";

const PAGE_SIZE = 20;

export default function OrdersPage() {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { selected } = useRestaurant();
  const selectedId = selected?.id;

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const result = await listRestaurantOrders(statusFilter || undefined, page, PAGE_SIZE, selectedId);
      setOrders(result.items);
      setTotal(result.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("loadError"));
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter, page, t, selectedId]);

  useEffect(() => {
    let active = true;

    const fetchOrders = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await listRestaurantOrders(statusFilter || undefined, page, PAGE_SIZE, selectedId);
        if (active) {
          setOrders(result.items);
          setTotal(result.total);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : t("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchOrders();
    return () => {
      active = false;
    };
  }, [statusFilter, page, t, selectedId]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const statusLabels: Record<string, string> = {
    pending: t("statuses.pending"),
    confirmed: t("statuses.confirmed"),
    preparing: t("statuses.preparing"),
    ready: t("statuses.ready"),
    picked_up: t("statuses.picked_up"),
    delivered: t("statuses.delivered"),
    cancelled: t("statuses.cancelled"),
  };

  const changeFilter = (status: string) => {
    setStatusFilter(status);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-sm text-[var(--foreground)]/60">{t("subtitle")}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => changeFilter("")}
          className={`cursor-pointer rounded-full px-4 py-2 text-sm font-bold transition-colors ${
            statusFilter === ""
              ? "bg-[var(--primary-color)] text-white"
              : "bg-[var(--surface-color)] text-[var(--foreground)]/70 hover:text-[var(--foreground)]"
          }`}
        >
          {tc("all")}
        </button>
        {ORDER_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => changeFilter(status)}
            className={`cursor-pointer rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              statusFilter === status
                ? "bg-[var(--primary-color)] text-white"
                : "bg-[var(--surface-color)] text-[var(--foreground)]/70 hover:text-[var(--foreground)]"
            }`}
          >
            {statusLabels[status] ?? status}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>
      ) : error ? (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
          <p className="text-sm font-bold text-red-600">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
          >
            {tc("retry")}
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
          <p className="text-sm text-[var(--foreground)]/60">{t("noOrders")}</p>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {orders.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/orders/${order.id}`}
                  className="flex flex-wrap items-center gap-4 rounded-3xl border border-black/5 bg-[var(--surface-color)] px-5 py-4 transition-colors hover:border-[var(--primary-color)]/40 dark:border-white/8"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-[var(--foreground)]">
                      {t("order")} #{order.id.slice(0, 8)}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--foreground)]/50">
                      {formatDateTime(order.created_at, locale)} · {order.items.length}{" "}
                      {t("items")} · {order.delivery_city}
                      {order.delivery_area &&
                      !order.delivery_street.startsWith(order.delivery_area)
                        ? `, ${order.delivery_area}`
                        : ""}
                    </p>
                  </div>
                  <p className="text-sm font-black text-[var(--foreground)]">
                    {formatPrice(order.total, tc("currency"))}
                  </p>
                  <OrderStatusBadge status={order.status} />
                  <span className="text-sm font-bold text-[var(--primary-color)]">
                    {t("viewDetails")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:opacity-40"
              aria-label="Previous page"
            >
              {locale === "ar" ? <MdChevronRight size={20} /> : <MdChevronLeft size={20} />}
            </button>
            <p className="text-sm font-bold text-[var(--foreground)]/70">
              {t("page")} {page} {t("of")} {totalPages}
            </p>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:opacity-40"
              aria-label="Next page"
            >
              {locale === "ar" ? <MdChevronLeft size={20} /> : <MdChevronRight size={20} />}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdReceiptLong } from "react-icons/md";

import { Link } from "@/i18n/navigation";
import { ApiError, apiFetch, dispatchAuthChanged } from "@/lib/api";

const pageSize = 10;

type OrderItem = {
  id: string;
  product_name: string;
  quantity: number;
  line_total: number;
};

type OrderStatus = "PENDING" | "ASSIGNED" | "PICKED_UP" | "DELIVERED" | "CANCELLED";

type CustomerOrder = {
  id: string;
  status: OrderStatus;
  total: number;
  created_at: string;
  items: OrderItem[];
};

function isOrderStatus(status: string): status is OrderStatus {
  return (
    status === "PENDING" ||
    status === "ASSIGNED" ||
    status === "PICKED_UP" ||
    status === "DELIVERED" ||
    status === "CANCELLED"
  );
}

type OrdersPageResponse = {
  items: CustomerOrder[];
  page: number;
  page_size: number;
  total: number;
};

function isOrderItem(value: unknown): value is OrderItem {
  return (
    !!value &&
    typeof value === "object" &&
    "id" in value &&
    typeof value.id === "string" &&
    "product_name" in value &&
    typeof value.product_name === "string" &&
    "quantity" in value &&
    typeof value.quantity === "number" &&
    "line_total" in value &&
    typeof value.line_total === "number"
  );
}

function isCustomerOrder(value: unknown): value is CustomerOrder {
  return (
    !!value &&
    typeof value === "object" &&
    "id" in value &&
    typeof value.id === "string" &&
    "status" in value &&
    typeof value.status === "string" &&
    isOrderStatus(value.status) &&
    "total" in value &&
    typeof value.total === "number" &&
    "created_at" in value &&
    typeof value.created_at === "string" &&
    "items" in value &&
    Array.isArray(value.items) &&
    value.items.every(isOrderItem)
  );
}

function isOrdersPageResponse(value: unknown): value is OrdersPageResponse {
  return (
    !!value &&
    typeof value === "object" &&
    "items" in value &&
    Array.isArray(value.items) &&
    value.items.every(isCustomerOrder) &&
    "page" in value &&
    typeof value.page === "number" &&
    "page_size" in value &&
    typeof value.page_size === "number" &&
    "total" in value &&
    typeof value.total === "number"
  );
}

export default function OrdersPage() {
  const t = useTranslations("ordersPage");
  const locale = useLocale();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState("");

  const priceFormatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EGP",
  });
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  useEffect(() => {
    let active = true;

    const loadOrders = async () => {
      setIsLoading(true);
      setError("");

      try {
        const response = await apiFetch(
          `/api/orders/mine?page=${page}&page_size=${pageSize}`,
          { redirectOnUnauthenticated: false },
        );
        if (!response.ok) {
          throw new Error(t("loadError"));
        }

        const payload: unknown = await response.json();
        if (!isOrdersPageResponse(payload)) {
          throw new Error(t("loadError"));
        }

        if (active) {
          setOrders(payload.items);
          setTotal(payload.total);
          setIsAuthenticated(true);
        }
      } catch (caughtError) {
        if (caughtError instanceof ApiError && caughtError.status === 401) {
          if (active) setIsAuthenticated(false);
          return;
        }
        console.error("Failed to load customer orders:", caughtError);
        if (active) {
          if (caughtError instanceof ApiError && caughtError.status === 403) {
            dispatchAuthChanged();
            setError(t("wrongAccountType"));
            return;
          }
          setError(
            caughtError instanceof Error ? caughtError.message : t("loadError"),
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadOrders();
    return () => {
      active = false;
    };
  }, [page, t]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleCancel = async (orderId: string) => {
    if (!window.confirm(t("cancelConfirm"))) return;
    setCancellingId(orderId);
    setCancelError("");
    try {
      const response = await apiFetch(`/api/orders/${orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
        redirectOnUnauthenticated: false,
      });
      if (!response.ok) {
        throw new Error(t("cancelError"));
      }
      setOrders((current) =>
        current.map((order) =>
          order.id === orderId
            ? { ...order, status: "CANCELLED" as const }
            : order,
        ),
      );
    } catch (caughtError) {
      if (caughtError instanceof ApiError && caughtError.status === 401) {
        setIsAuthenticated(false);
        return;
      }
      console.error("Failed to cancel order:", caughtError);
      setCancelError(
        caughtError instanceof Error ? caughtError.message : t("cancelError"),
      );
    } finally {
      setCancellingId(null);
    }
  };

  const orderStatusLabels: Record<OrderStatus, string> = {
    PENDING: t("statusPending"),
    ASSIGNED: t("statusAssigned"),
    PICKED_UP: t("statusPickedUp"),
    DELIVERED: t("statusDelivered"),
    CANCELLED: t("statusCancelled"),
  };
  return (
    <main className="min-h-[calc(100vh-72px)] bg-[var(--background)]">
      <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14">
        <h1 className="text-4xl font-black text-[var(--foreground)]">
          {t("title")}
        </h1>
        <p className="mt-3 text-sm text-[var(--foreground)]/60">
          {t("description")}
        </p>

        {isLoading ? (
          <p className="mt-8 text-sm text-[var(--foreground)]/60" role="status">
            {t("loading")}
          </p>
        ) : error ? (
          <p
            role="alert"
            className="mt-8 max-w-xl rounded-2xl bg-red-500/5 p-5 text-sm text-red-600"
          >
            {error}
          </p>
        ) : isAuthenticated === false ? (
          <section className="mt-8 rounded-3xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 px-6 py-12 text-center">
            <MdReceiptLong
              size={42}
              className="mx-auto text-[var(--primary-color)]"
              aria-hidden="true"
            />
            <p className="mt-4 text-[var(--foreground)]/65">
              {t("loginRequired")}
            </p>
            <Link
              href="/login"
              className="mt-6 inline-flex h-11 items-center rounded-full bg-[var(--primary-color)] px-5 text-sm font-bold text-white"
            >
              {t("login")}
            </Link>
          </section>
        ) : orders.length === 0 ? (
          <section className="mt-8 rounded-3xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 px-6 py-12 text-center">
            <MdReceiptLong
              size={42}
              className="mx-auto text-[var(--primary-color)]"
              aria-hidden="true"
            />
            <p className="mt-4 text-[var(--foreground)]/65">{t("empty")}</p>
            <Link
              href="/restaurants"
              className="mt-6 inline-flex h-11 items-center rounded-full bg-[var(--primary-color)] px-5 text-sm font-bold text-white"
            >
              {t("browseRestaurants")}
            </Link>
          </section>
        ) : (
          <>
            {cancelError ? (
              <p
                role="alert"
                className="mt-8 max-w-xl rounded-2xl bg-red-500/5 p-5 text-sm text-red-600"
              >
                {cancelError}
              </p>
            ) : null}
            <ul className="mt-8 space-y-4">
              {orders.map((order) => (
                <li
                  key={order.id}
                  className="rounded-3xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="font-black text-[var(--foreground)]">
                        {t("orderNumber")} #{order.id.slice(0, 8)}
                      </h2>
                      <p className="mt-1 text-xs text-[var(--foreground)]/55">
                        {dateFormatter.format(new Date(order.created_at))}
                      </p>
                    </div>
                    <p className="text-lg font-black text-[var(--primary-color)]">
                      {priceFormatter.format(order.total)}
                    </p>
                  </div>

                  <div className="mt-4">
                    <div className="rounded-2xl bg-[var(--background)]/70 p-4">
                      <p className="text-xs font-bold text-[var(--foreground)]/55">
                        {t("orderStatus")}
                      </p>
                      <p className="mt-1 text-sm font-bold text-[var(--foreground)]">
                        {orderStatusLabels[order.status]}
                      </p>
                    </div>
                  </div>

                  <ul className="mt-4 divide-y divide-[var(--foreground)]/8">
                    {order.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-4 py-3 text-sm"
                      >
                        <span className="text-[var(--foreground)]/70">
                          {item.product_name} × {item.quantity}
                        </span>
                        <span className="shrink-0 font-bold text-[var(--foreground)]">
                          {priceFormatter.format(item.line_total)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {order.status === "PENDING" && (
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleCancel(order.id)}
                        disabled={cancellingId === order.id}
                        className="h-10 rounded-full border border-red-500/40 px-4 text-sm font-bold text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {cancellingId === order.id
                          ? t("cancelling")
                          : t("cancelOrder")}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            {totalPages > 1 && (
              <nav
                className="mt-8 flex items-center justify-center gap-4"
                aria-label={t("pagination")}
              >
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={page <= 1 || isLoading}
                  className="h-10 rounded-full border border-[var(--foreground)]/10 px-4 text-sm font-bold text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {t("previous")}
                </button>
                <p className="text-sm text-[var(--foreground)]/65">
                  {t("page", { current: page, total: totalPages })}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  disabled={page >= totalPages || isLoading}
                  className="h-10 rounded-full border border-[var(--foreground)]/10 px-4 text-sm font-bold text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {t("next")}
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdArrowBack } from "react-icons/md";

import { Link, useRouter } from "@/i18n/navigation";
import {
  ADMIN_NEXT_STATUSES,
  assignDelivery,
  cancelOrder,
  canAdminCancel,
  getOrder,
  listDrivers,
  updateOrderStatus,
  type Driver,
  type Order,
  type OrderStatus,
} from "@/lib/api";
import { formatDateTime, formatPrice } from "@/lib/format";
import OrderStatusBadge from "@/components/shared/OrderStatusBadge";

export default function OrderDetailPage({ params }: PageProps<"/[locale]/orders/[id]">) {
  const t = useTranslations("orders");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();

  const [orderId, setOrderId] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [isActing, setIsActing] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showAssign, setShowAssign] = useState(false);
  const [deliveryManId, setDeliveryManId] = useState("");
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [driversLoading, setDriversLoading] = useState(false);
  const [driversError, setDriversError] = useState("");

  useEffect(() => {
    if (!showAssign) return;
    let active = true;
    const fetchDrivers = async () => {
      setDriversLoading(true);
      setDriversError("");
      try {
        const result = await listDrivers();
        if (active) setDrivers(result.items);
      } catch (caught) {
        if (active) setDriversError(caught instanceof Error ? caught.message : t("driversLoadError"));
      } finally {
        if (active) setDriversLoading(false);
      }
    };
    void fetchDrivers();
    return () => {
      active = false;
    };
  }, [showAssign, t]);

  useEffect(() => {
    let active = true;
    void params.then((p) => {
      if (active) setOrderId(p.id);
    });
    return () => {
      active = false;
    };
  }, [params]);

  useEffect(() => {
    if (!orderId) return;
    let active = true;

    const fetchOrder = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await getOrder(orderId);
        if (active) setOrder(result);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : tc("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchOrder();
    return () => {
      active = false;
    };
  }, [orderId, t, tc]);

  const runAction = async (fn: () => Promise<Order>) => {
    setIsActing(true);
    setActionError("");
    try {
      const updated = await fn();
      setOrder(updated);
      setShowCancel(false);
      setShowAssign(false);
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : tc("loadError"));
    } finally {
      setIsActing(false);
    }
  };

  const handleStatus = (status: OrderStatus) => {
    if (!order) return;
    void runAction(() => updateOrderStatus(order.id, status));
  };

  const handleCancel = () => {
    if (!order) return;
    void runAction(() => cancelOrder(order.id, cancelReason.trim() || undefined));
  };

  const handleAssign = () => {
    if (!order || !deliveryManId) return;
    void runAction(() => assignDelivery(order.id, deliveryManId));
  };

  if (isLoading) {
    return <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>;
  }

  if (error || !order) {
    return (
      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
        <p className="text-sm font-bold text-red-600">{error || tc("loadError")}</p>
        <button
          type="button"
          onClick={() => router.push("/orders")}
          className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
        >
          {tc("back")}
        </button>
      </div>
    );
  }

  const nextStatuses = ADMIN_NEXT_STATUSES[order.status] ?? [];
  const statusLabels: Record<string, string> = {
    pending: t("statuses.pending"),
    confirmed: t("statuses.confirmed"),
    preparing: t("statuses.preparing"),
    ready: t("statuses.ready"),
    picked_up: t("statuses.picked_up"),
    delivered: t("statuses.delivered"),
    cancelled: t("statuses.cancelled"),
  };

  return (
    <div className="space-y-6">
      <Link
        href="/orders"
        className="inline-flex items-center gap-2 text-sm font-bold text-[var(--primary-color)] hover:underline"
      >
        <MdArrowBack size={18} />
        {tc("back")}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">
            {t("order")} #{order.id.slice(0, 8)}
          </h1>
          <p className="mt-1 text-sm text-[var(--foreground)]/60">
            {formatDateTime(order.created_at, locale)}
          </p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      {actionError && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{actionError}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="space-y-6">
          <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
            <h2 className="text-lg font-black text-[var(--foreground)]">{t("items")}</h2>
            <ul className="mt-4 space-y-3">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-black/5 bg-[var(--background)] px-4 py-3 dark:border-white/8"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--foreground)]">
                      {item.product_name} × {item.quantity}
                    </p>
                    {item.note && (
                      <p className="truncate text-xs text-[var(--foreground)]/50">{item.note}</p>
                    )}
                  </div>
                  <p className="shrink-0 text-sm font-black text-[var(--foreground)]">
                    {formatPrice(item.line_total, tc("currency"))}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-4 space-y-1.5 border-t border-black/5 pt-4 text-sm dark:border-white/8">
              <p className="flex justify-between text-[var(--foreground)]/70">
                <span>{t("subtotal")}</span>
                <span className="font-bold text-[var(--foreground)]">
                  {formatPrice(order.subtotal, tc("currency"))}
                </span>
              </p>
              <p className="flex justify-between text-[var(--foreground)]/70">
                <span>{t("deliveryFee")}</span>
                <span className="font-bold text-[var(--foreground)]">
                  {formatPrice(order.delivery_fee, tc("currency"))}
                </span>
              </p>
              <p className="flex justify-between text-[var(--foreground)]/70">
                <span>{t("total")}</span>
                <span className="font-black text-[var(--foreground)]">
                  {formatPrice(order.total, tc("currency"))}
                </span>
              </p>
              <p className="flex justify-between text-[var(--foreground)]/70">
                <span>{t("paymentMethod")}</span>
                <span className="font-bold text-[var(--foreground)]">{order.payment_method ?? "—"}</span>
              </p>
              <p className="flex justify-between text-[var(--foreground)]/70">
                <span>{t("paymentStatus")}</span>
                <span className="font-bold text-[var(--foreground)]">{order.payment_status}</span>
              </p>
            </div>
          </div>

          {order.note && (
            <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 dark:border-white/8">
              <h2 className="text-sm font-black text-[var(--foreground)]">{t("note")}</h2>
              <p className="mt-2 text-sm leading-7 text-[var(--foreground)]/70">{order.note}</p>
            </div>
          )}
        </section>

        <section className="space-y-6">
          <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
            <h2 className="text-lg font-black text-[var(--foreground)]">{t("address")}</h2>
            <p className="mt-3 text-sm leading-7 text-[var(--foreground)]/70">
              {order.delivery_street}
              {order.delivery_building_number ? `, ${order.delivery_building_number}` : ""}
              <br />
              {order.delivery_area}, {order.delivery_city}
            </p>
            <p className="mt-3 text-sm text-[var(--foreground)]/70">
              {t("deliveryPhone")}:{" "}
              <span dir="ltr" className="font-bold text-[var(--foreground)]">
                {order.delivery_phone}
              </span>
            </p>
            {order.cancel_reason && (
              <p className="mt-3 text-sm text-red-600">
                {t("cancelReason")}: {order.cancel_reason}
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
            <h2 className="text-lg font-black text-[var(--foreground)]">{t("actions")}</h2>

            {nextStatuses.length === 0 && !canAdminCancel(order.status) && order.status !== "ready" && (
              <p className="mt-3 text-sm text-[var(--foreground)]/60">{tc("noResults")}</p>
            )}

            <div className="mt-4 space-y-3">
              {nextStatuses.map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={isActing}
                  onClick={() => handleStatus(status)}
                  className={`w-full cursor-pointer rounded-full py-3 text-sm font-black text-white transition-colors disabled:opacity-60 ${
                    status === "cancelled"
                      ? "bg-red-500 hover:bg-red-600"
                      : "bg-[var(--primary-color)] hover:bg-[var(--primary-hover)]"
                  }`}
                >
                  {status === "cancelled" ? t("cancelOrder") : (statusLabels[status] ?? status)}
                </button>
              ))}

              {order.status === "ready" && (
                <>
                  {!showAssign ? (
                    <button
                      type="button"
                      onClick={() => setShowAssign(true)}
                      className="w-full cursor-pointer rounded-full border-2 border-[var(--primary-color)] py-3 text-sm font-black text-[var(--primary-color)] transition-colors hover:bg-[var(--primary-color)]/10"
                    >
                      {t("assignDelivery")}
                    </button>
                  ) : (
                    <div className="space-y-3 rounded-2xl border border-black/5 bg-[var(--background)] p-4 dark:border-white/8">
                      <p className="text-xs leading-6 text-[var(--foreground)]/60">
                        {t("assignDeliveryDescription")}
                      </p>
                      {driversLoading ? (
                        <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>
                      ) : driversError ? (
                        <p className="text-sm font-bold text-red-600">{driversError}</p>
                      ) : drivers.length === 0 ? (
                        <p className="text-sm font-bold text-[var(--foreground)]/60">{t("noDrivers")}</p>
                      ) : (
                        <select
                          value={deliveryManId}
                          onChange={(event) => setDeliveryManId(event.target.value)}
                          className="w-full cursor-pointer rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
                        >
                          <option value="">{t("selectDriver")}</option>
                          {drivers.map((driver) => (
                            <option key={driver.id} value={driver.id}>
                              {driver.name} — {driver.phone}
                            </option>
                          ))}
                        </select>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isActing || !deliveryManId}
                          onClick={handleAssign}
                          className="flex-1 cursor-pointer rounded-full bg-[var(--primary-color)] py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
                        >
                          {t("assign")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAssign(false)}
                          className="flex-1 cursor-pointer rounded-full border border-[var(--foreground)]/10 py-2.5 text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]"
                        >
                          {tc("cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {canAdminCancel(order.status) && !nextStatuses.includes("cancelled") && (
                <>
                  {!showCancel ? (
                    <button
                      type="button"
                      onClick={() => setShowCancel(true)}
                      className="w-full cursor-pointer rounded-full border-2 border-red-500 py-3 text-sm font-black text-red-600 transition-colors hover:bg-red-500/10"
                    >
                      {t("cancelOrder")}
                    </button>
                  ) : (
                    <div className="space-y-3 rounded-2xl border border-black/5 bg-[var(--background)] p-4 dark:border-white/8">
                      <p className="text-sm font-bold text-[var(--foreground)]">{t("confirmCancel")}</p>
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(event) => setCancelReason(event.target.value)}
                        placeholder={t("cancelReasonPlaceholder")}
                        className="w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isActing}
                          onClick={handleCancel}
                          className="flex-1 cursor-pointer rounded-full bg-red-500 py-2.5 text-sm font-bold text-white transition-colors hover:bg-red-600 disabled:opacity-60"
                        >
                          {tc("confirm")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCancel(false)}
                          className="flex-1 cursor-pointer rounded-full border border-[var(--foreground)]/10 py-2.5 text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]"
                        >
                          {tc("cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

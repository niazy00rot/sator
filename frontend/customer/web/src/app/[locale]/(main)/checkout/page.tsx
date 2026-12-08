"use client";

import { FormEvent, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdCheckCircle } from "react-icons/md";

import { Link } from "@/i18n/navigation";
import { ApiError, apiFetch, dispatchAuthChanged } from "@/lib/api";

const cartUpdatedEvent = "sator:cart-updated";

type Cart = {
  restaurant_name: string;
  items: {
    id: string;
    product_name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }[];
  subtotal: number;
};

type CheckoutOrder = {
  id: string;
  status: string;
  delivery_status?: string;
};

function isCheckoutOrder(payload: unknown): payload is CheckoutOrder {
  return (
    !!payload &&
    typeof payload === "object" &&
    "id" in payload &&
    typeof payload.id === "string" &&
    "status" in payload &&
    typeof payload.status === "string" &&
    (!("delivery_status" in payload) ||
      typeof payload.delivery_status === "string")
  );
}

export default function CheckoutPage() {
  const t = useTranslations("cart");
  const locale = useLocale();
  const [cart, setCart] = useState<Cart | null>(null);
  const [orderConfirmation, setOrderConfirmation] =
    useState<CheckoutOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [error, setError] = useState("");
  const priceFormatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EGP",
  });

  useEffect(() => {
    let active = true;

    const loadCart = async () => {
      try {
        const response = await apiFetch("/api/cart");
        if (response.status === 404) {
          if (active) setCart(null);
          return;
        }
        if (!response.ok) {
          throw new Error(t("loadError"));
        }

        const data: Cart = await response.json();
        if (active) setCart(data);
      } catch (caughtError) {
        console.error("Failed to load checkout cart:", caughtError);
        // A 401 is redirected to login centrally by apiFetch.
        if (caughtError instanceof ApiError && caughtError.status === 401) {
          return;
        }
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

    void loadCart();
    return () => {
      active = false;
    };
  }, [t]);

  const handleCheckout = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cart?.items.length) return;

    const formData = new FormData(event.currentTarget);
    setError("");
    setIsPlacingOrder(true);

    try {
      const deliveryAddress = String(
        formData.get("delivery_address") ?? "",
      ).trim();
      const legacyArea = Array.from(deliveryAddress).slice(0, 100).join("");
      const response = await apiFetch("/api/cart/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          delivery_city: String(formData.get("delivery_city") ?? "").trim(),
          delivery_address: deliveryAddress,
          delivery_area: legacyArea,
          delivery_street: deliveryAddress,
          delivery_building_number:
            String(formData.get("delivery_building_number") ?? "").trim() ||
            null,
          delivery_phone: String(formData.get("delivery_phone") ?? "").trim(),
          note: String(formData.get("note") ?? "").trim() || null,
        }),
      });

      if (!response.ok) {
        const errorPayload: unknown = await response.json().catch(() => null);
        const apiError =
          errorPayload &&
          typeof errorPayload === "object" &&
          "error" in errorPayload &&
          typeof errorPayload.error === "string"
            ? errorPayload.error
            : null;
        const details =
          errorPayload &&
          typeof errorPayload === "object" &&
          "details" in errorPayload &&
          typeof errorPayload.details === "string"
            ? errorPayload.details
            : null;
        throw new Error(
          apiError
            ? details
              ? `${apiError}: ${details}`
              : apiError
            : `${t("checkoutError")} (HTTP ${response.status})`,
        );
      }

      const payload: unknown = await response.json();
      if (!isCheckoutOrder(payload)) {
        throw new Error(t("checkoutError"));
      }

      setOrderConfirmation(payload);
      setCart(null);
      window.dispatchEvent(new Event(cartUpdatedEvent));
    } catch (caughtError) {
      console.error("Failed to place order:", caughtError);
      // A 401 is redirected to login centrally by apiFetch.
      if (caughtError instanceof ApiError && caughtError.status === 401) {
        return;
      }
      if (caughtError instanceof ApiError && caughtError.status === 403) {
        dispatchAuthChanged();
        setError(t("wrongAccountType"));
        return;
      }
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : t("checkoutError"),
      );
    } finally {
      setIsPlacingOrder(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-72px)] bg-[var(--background)]">
      <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14">
        <h1 className="text-4xl font-black text-[var(--foreground)]">
          {t("checkoutTitle")}
        </h1>
        <p className="mt-3 text-sm text-[var(--foreground)]/60">
          {t("checkoutDescription")}
        </p>

        {error && (
          <p
            role="alert"
            className="mt-6 rounded-2xl bg-red-500/5 p-5 text-sm text-red-600"
          >
            {error}
          </p>
        )}

        {isLoading ? (
          <p className="mt-8 text-sm text-[var(--foreground)]/60">
            {t("loading")}
          </p>
        ) : orderConfirmation ? (
          <section className="mt-10 ml-auto mr-auto max-w-2xl rounded-3xl border border-green-600/15 bg-[var(--surface-color)]/35 px-6 py-10 text-center">
            <MdCheckCircle
              size={46}
              className="mx-auto text-green-600"
              aria-hidden="true"
            />
            <h2 className="mt-4 text-2xl font-black text-[var(--foreground)]">
              {t("orderSuccess")}
            </h2>
            <p className="mt-2 text-sm text-[var(--foreground)]/65">
              {t("orderNumber")}: {orderConfirmation.id}
            </p>
            <p className="mt-4 text-sm font-bold text-[var(--foreground)]">
              {t("orderStatus")}:{" "}
              {orderConfirmation.status === "pending"
                ? t("orderPending")
                : orderConfirmation.status}
            </p>
            {orderConfirmation.delivery_status && (
              <p className="mt-1 text-sm text-[var(--foreground)]/65">
                {t("deliveryStatus")}:{" "}
                {orderConfirmation.delivery_status === "pending"
                  ? t("deliveryPending")
                  : orderConfirmation.delivery_status}
              </p>
            )}
            <Link
              href="/orders"
              className="mt-6 inline-flex h-11 items-center rounded-full bg-[var(--primary-color)] px-5 text-sm font-bold text-white"
            >
              {t("viewOrders")}
            </Link>
            <Link
              href="/restaurants"
              className="ms-3 mt-6 inline-flex h-11 items-center rounded-full border border-[var(--foreground)]/10 px-5 text-sm font-bold text-[var(--foreground)]"
            >
              {t("browseRestaurants")}
            </Link>
          </section>
        ) : !cart?.items.length ? (
          <section className="mt-8 rounded-3xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 px-6 py-12 text-center">
            <p className="text-[var(--foreground)]/65">{t("empty")}</p>
            <Link
              href="/cart"
              className="mt-6 inline-flex h-11 items-center rounded-full bg-[var(--primary-color)] px-5 text-sm font-bold text-white"
            >
              {t("backToCart")}
            </Link>
          </section>
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
            <form
              onSubmit={handleCheckout}
              className="space-y-4 rounded-3xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 p-6 sm:p-8"
            >
              <h2 className="text-xl font-black text-[var(--foreground)]">
                {t("deliveryDetails")}
              </h2>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[var(--foreground)]/70">
                  {t("city")}
                </span>
                <input
                  name="delivery_city"
                  required
                  maxLength={100}
                  autoComplete="address-level2"
                  className="h-12 w-full rounded-xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 text-sm text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[var(--foreground)]/70">
                  {t("address")}
                </span>
                <input
                  name="delivery_address"
                  required
                  maxLength={255}
                  autoComplete="street-address"
                  className="h-12 w-full rounded-xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 text-sm text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[var(--foreground)]/70">
                  {t("phone")}
                </span>
                <input
                  name="delivery_phone"
                  type="tel"
                  required
                  maxLength={20}
                  autoComplete="tel"
                  className="h-12 w-full rounded-xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 text-sm text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[var(--foreground)]/70">
                  {t("buildingNumber")}
                </span>
                <input
                  name="delivery_building_number"
                  maxLength={30}
                  className="h-12 w-full rounded-xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 text-sm text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-[var(--foreground)]/70">
                  {t("orderNote")}
                </span>
                <textarea
                  name="note"
                  rows={3}
                  className="w-full resize-y rounded-xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
                />
              </label>
              <p className="text-sm text-[var(--foreground)]/60">
                {t("cashOnDelivery")}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/cart"
                  className="inline-flex h-12 items-center justify-center rounded-full border border-[var(--foreground)]/10 px-5 text-sm font-bold text-[var(--foreground)]"
                >
                  {t("backToCart")}
                </Link>
                <button
                  type="submit"
                  disabled={isPlacingOrder}
                  className="inline-flex h-12 flex-1 items-center justify-center rounded-full bg-[var(--primary-color)] px-5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isPlacingOrder ? t("placingOrder") : t("confirmOrder")}
                </button>
              </div>
            </form>

            <aside className="h-fit rounded-2xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 p-5">
              <h2 className="text-lg font-black text-[var(--foreground)]">
                {t("summary")}
              </h2>
              <p className="mt-2 text-sm text-[var(--foreground)]/60">
                {cart.restaurant_name}
              </p>
              <ul className="mt-4 space-y-3 border-t border-[var(--foreground)]/10 pt-4">
                {cart.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex justify-between gap-3 text-sm"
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
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--foreground)]/10 pt-4">
                <span className="font-bold text-[var(--foreground)]/65">
                  {t("subtotal")}
                </span>
                <span className="font-black text-[var(--primary-color)]">
                  {priceFormatter.format(cart.subtotal)}
                </span>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  MdAdd,
  MdDeleteOutline,
  MdRemove,
  MdShoppingCart,
} from "react-icons/md";

import { Link } from "@/i18n/navigation";
import { ApiError, apiFetch, dispatchAuthChanged } from "@/lib/api";

const cartUpdatedEvent = "sator:cart-updated";

type CartItem = {
  id: string;
  product_id: string;
  product_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
};

type Cart = {
  restaurant_name: string;
  items: CartItem[];
  subtotal: number;
};

export default function CartRoute() {
  const t = useTranslations("cart");
  const locale = useLocale();
  const [cart, setCart] = useState<Cart | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const priceFormatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EGP",
  });

  useEffect(() => {
    let active = true;

    const loadCart = async () => {
      setIsLoading(true);
      setError("");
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

  const removeItem = async (itemId: string) => {
    setBusyItemId(itemId);
    setError("");
    try {
      const response = await apiFetch(`/api/cart/items/${itemId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(t("removeError"));
      }

      setCart((currentCart) => {
        if (!currentCart) return currentCart;
        const items = currentCart.items.filter((item) => item.id !== itemId);
        return {
          ...currentCart,
          items,
          subtotal: items.reduce((total, item) => total + item.line_total, 0),
        };
      });
      window.dispatchEvent(new Event(cartUpdatedEvent));
    } catch (caughtError) {
      if (caughtError instanceof ApiError && caughtError.status === 401) {
        return;
      }
      if (caughtError instanceof ApiError && caughtError.status === 403) {
        dispatchAuthChanged();
        setError(t("wrongAccountType"));
        return;
      }
      setError(
        caughtError instanceof Error ? caughtError.message : t("removeError"),
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const changeQuantity = async (item: CartItem, change: -1 | 1) => {
    const quantity = item.quantity + change;
    if (quantity < 1) return;

    setBusyItemId(item.id);
    setError("");
    try {
      const response = await apiFetch(`/api/cart/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity }),
      });
      if (!response.ok) {
        throw new Error(t("quantityUpdateError"));
      }

      const updatedCart: Cart = await response.json();
      setCart(updatedCart);
      window.dispatchEvent(new Event(cartUpdatedEvent));
    } catch (caughtError) {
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
          : t("quantityUpdateError"),
      );
    } finally {
      setBusyItemId(null);
    }
  };

  return (
    <main className="min-h-[calc(100vh-72px)] bg-[var(--background)]">
      <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14">
        <h1 className="text-4xl font-black text-[var(--foreground)]">
          {t("title")}
        </h1>

        {error && (
          <p role="alert" className="mt-6 rounded-2xl bg-red-500/5 p-5 text-sm text-red-600">
            {error}
          </p>
        )}

        {isLoading ? (
          <p className="mt-8 text-sm text-[var(--foreground)]/60">
            {t("loading")}
          </p>
        ) : !cart?.items.length ? (
          <section className="mt-8 rounded-3xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 px-6 py-12 text-center">
            <MdShoppingCart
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
          <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_280px]">
            <section className="space-y-3" aria-label={t("items")}>
              <h2 className="mb-4 text-xl font-black text-[var(--foreground)]">
                {cart.restaurant_name}
              </h2>
              {cart.items.map((item) => (
                <article
                  key={item.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 p-4"
                >
                  <div className="min-w-0">
                    <h3 className="font-bold text-[var(--foreground)]">
                      {item.product_name}
                    </h3>
                    <p className="mt-1 text-sm text-[var(--foreground)]/60">
                      {priceFormatter.format(item.unit_price)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="flex items-center gap-2 rounded-full border border-[var(--foreground)]/10 p-1">
                      <button
                        type="button"
                        onClick={() => void changeQuantity(item, -1)}
                        disabled={item.quantity <= 1 || busyItemId !== null}
                        aria-label={t("decreaseQuantity", {
                          name: item.product_name,
                        })}
                        className="grid size-8 place-items-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <MdRemove size={18} aria-hidden="true" />
                      </button>
                      <span
                        aria-live="polite"
                        className="min-w-5 text-center text-sm font-bold text-[var(--foreground)]"
                      >
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => void changeQuantity(item, 1)}
                        disabled={busyItemId !== null}
                        aria-label={t("increaseQuantity", {
                          name: item.product_name,
                        })}
                        className="grid size-8 place-items-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:cursor-wait disabled:opacity-40"
                      >
                        <MdAdd size={18} aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-sm font-extrabold text-[var(--primary-color)]">
                      {priceFormatter.format(item.line_total)}
                    </p>
                    <button
                      type="button"
                      onClick={() => void removeItem(item.id)}
                      disabled={busyItemId !== null}
                      aria-label={t("removeItem", { name: item.product_name })}
                      className="grid size-9 place-items-center rounded-full text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-50"
                    >
                      <MdDeleteOutline size={20} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))}
            </section>

            <aside className="h-fit rounded-2xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 p-5">
              <h2 className="text-lg font-black text-[var(--foreground)]">
                {t("summary")}
              </h2>
              <div className="mt-5 flex items-center justify-between gap-3 border-t border-[var(--foreground)]/10 pt-4">
                <span className="font-bold text-[var(--foreground)]/65">
                  {t("subtotal")}
                </span>
                <span className="font-black text-[var(--primary-color)]">
                  {priceFormatter.format(cart.subtotal)}
                </span>
              </div>
              <p className="mt-4 text-xs text-[var(--foreground)]/60">
                {t("checkoutPrompt")}
              </p>
              <Link
                href="/checkout"
                className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-full bg-[var(--primary-color)] px-5 text-sm font-bold text-white transition hover:bg-[var(--primary-hover)]"
              >
                {t("orderNow")}
              </Link>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

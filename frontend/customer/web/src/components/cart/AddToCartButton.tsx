"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { MdAddShoppingCart } from "react-icons/md";

import { useRouter } from "@/i18n/navigation";

const cartUpdatedEvent = "sator:cart-updated";

function getErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  if ("error" in payload && typeof payload.error === "string") {
    return payload.error;
  }
  if ("message" in payload && typeof payload.message === "string") {
    return payload.message;
  }
  return null;
}

export default function AddToCartButton({
  productId,
}: {
  productId: string;
}) {
  const t = useTranslations("restaurants");
  const router = useRouter();
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState("");

  const addToCart = async () => {
    setIsAdding(true);
    setError("");

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/cart/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ product_id: productId, quantity: 1 }),
      });

      if (response.status === 401) {
        router.push("/login");
        return;
      }
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        throw new Error(getErrorMessage(payload) ?? t("cartAddError"));
      }

      window.dispatchEvent(new Event(cartUpdatedEvent));
    } catch (caughtError) {
      setError(
        caughtError instanceof Error ? caughtError.message : t("cartAddError"),
      );
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => void addToCart()}
        disabled={isAdding}
        className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--primary-color)] px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
      >
        <MdAddShoppingCart size={18} aria-hidden="true" />
        {isAdding ? t("addingToCart") : t("addToCart")}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

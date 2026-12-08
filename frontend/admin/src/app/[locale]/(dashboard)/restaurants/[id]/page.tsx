"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { MdArrowBack } from "react-icons/md";

import { Link, useRouter } from "@/i18n/navigation";
import {
  deleteRestaurant,
  deleteRestaurantCover,
  deleteRestaurantLogo,
  getRestaurant,
  setRestaurantOpen,
  updateRestaurant,
  updateRestaurantStatus,
  uploadRestaurantCover,
  uploadRestaurantLogo,
  type Restaurant,
  type UpdateRestaurantInput,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import RestaurantStatusBadge from "@/components/shared/RestaurantStatusBadge";

const inputClassName =
  "w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]";

export default function RestaurantDetailPage({ params }: PageProps<"/[locale]/restaurants/[id]">) {
  const t = useTranslations("restaurants");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();

  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [isActing, setIsActing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [commissionInput, setCommissionInput] = useState("");

  // Edit form state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [street, setStreet] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");

  useEffect(() => {
    let active = true;
    void params.then((p) => {
      if (active) setRestaurantId(p.id);
    });
    return () => {
      active = false;
    };
  }, [params]);

  useEffect(() => {
    if (!restaurantId) return;
    let active = true;

    const fetchRestaurant = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await getRestaurant(restaurantId);
        if (!active) return;
        setRestaurant(result);
        setName(result.name);
        setPhone(result.phone);
        setEmail(result.email ?? "");
        setCity(result.city);
        setArea(result.area);
        setStreet(result.street);
        setDescription(result.description ?? "");
        setLogoUrl(result.logo_url ?? "");
        setCoverUrl(result.cover_image_url ?? "");
        setCommissionInput(
          result.commission_rate === null || result.commission_rate === undefined
            ? ""
            : String(result.commission_rate),
        );
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : tc("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchRestaurant();
    return () => {
      active = false;
    };
  }, [restaurantId, t, tc]);

  const runAction = async (fn: () => Promise<Restaurant | void>, onDone?: (r: Restaurant) => void) => {
    setIsActing(true);
    setActionError("");
    setActionSuccess("");
    try {
      const result = await fn();
      if (result && typeof result === "object" && "id" in result) {
        setRestaurant(result as Restaurant);
        onDone?.(result as Restaurant);
      }
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : tc("loadError"));
    } finally {
      setIsActing(false);
    }
  };

  const handleStatus = (status: string) => {
    if (!restaurant) return;
    void runAction(() => updateRestaurantStatus(restaurant.id, { status }));
  };

  const handleCommission = () => {
    if (!restaurant) return;
    const rate = commissionInput.trim() === "" ? undefined : Number(commissionInput);
    if (rate !== undefined && (Number.isNaN(rate) || rate < 0 || rate > 100)) {
      setActionError(t("commissionInvalid"));
      return;
    }
    void runAction(() => updateRestaurantStatus(restaurant.id, { commission_rate: rate }));
  };

  const handleToggleOpen = () => {
    if (!restaurant) return;
    void runAction(() => setRestaurantOpen(restaurant.id, !restaurant.is_open));
  };

  const handleSave = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!restaurant) return;
    setIsSaving(true);
    setActionError("");
    setActionSuccess("");
    const input: UpdateRestaurantInput = {
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      area: area.trim(),
      street: street.trim(),
      description: description.trim() || null,
      email: email.trim() || null,
      logo_url: logoUrl.trim() || null,
      cover_image_url: coverUrl.trim() || null,
    };
    updateRestaurant(restaurant.id, input)
      .then((updated) => {
        setRestaurant(updated);
        setActionSuccess(t("saved"));
      })
      .catch((caught: unknown) => {
        setActionError(caught instanceof Error ? caught.message : tc("loadError"));
      })
      .finally(() => setIsSaving(false));
  };

  const handleImageUpload = (kind: "logo" | "cover", file: File | undefined) => {
    if (!restaurant || !file) return;
    const upload = kind === "logo" ? uploadRestaurantLogo : uploadRestaurantCover;
    void runAction(() => upload(restaurant.id, file));
  };

  const handleImageDelete = (kind: "logo" | "cover") => {
    if (!restaurant) return;
    const remove = kind === "logo" ? deleteRestaurantLogo : deleteRestaurantCover;
    void runAction(() => remove(restaurant.id));
  };

  const handleDelete = () => {
    if (!restaurant) return;
    setIsActing(true);
    setActionError("");
    deleteRestaurant(restaurant.id)
      .then(() => router.replace("/restaurants"))
      .catch((caught: unknown) => {
        setActionError(caught instanceof Error ? caught.message : tc("loadError"));
        setIsActing(false);
      });
  };

  if (isLoading) {
    return <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>;
  }

  if (error || !restaurant) {
    return (
      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
        <p className="text-sm font-bold text-red-600">{error || tc("loadError")}</p>
        <button
          type="button"
          onClick={() => router.push("/restaurants")}
          className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
        >
          {tc("back")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/restaurants"
        className="inline-flex items-center gap-2 text-sm font-bold text-[var(--primary-color)] hover:underline"
      >
        <MdArrowBack size={18} />
        {tc("back")}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{restaurant.name}</h1>
          <p className="mt-1 text-sm text-[var(--foreground)]/60">
            {restaurant.city}, {restaurant.area} · {restaurant.phone} ·{" "}
            {t("createdAt")}: {formatDateTime(restaurant.created_at, locale)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RestaurantStatusBadge status={restaurant.status} />
          <span
            className={`rounded-full px-3 py-1 text-xs font-black ${
              restaurant.is_open
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-black/10 text-[var(--foreground)]/70"
            }`}
          >
            {restaurant.is_open ? t("open") : t("closed")}
          </span>
        </div>
      </div>

      {actionError && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{actionError}</p>
      )}
      {actionSuccess && (
        <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-600">{actionSuccess}</p>
      )}

      {/* Status + commission */}
      <section className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
        <h2 className="text-lg font-black text-[var(--foreground)]">{t("approval")}</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          {restaurant.status !== "approved" && (
            <button
              type="button"
              disabled={isActing}
              onClick={() => handleStatus("approved")}
              className="cursor-pointer rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
            >
              {t("approve")}
            </button>
          )}
          {restaurant.status !== "rejected" && (
            <button
              type="button"
              disabled={isActing}
              onClick={() => handleStatus("rejected")}
              className="cursor-pointer rounded-full bg-red-500 px-5 py-2.5 text-sm font-black text-white transition-colors hover:bg-red-600 disabled:opacity-60"
            >
              {t("reject")}
            </button>
          )}
          {restaurant.status !== "suspended" && (
            <button
              type="button"
              disabled={isActing}
              onClick={() => handleStatus("suspended")}
              className="cursor-pointer rounded-full bg-zinc-600 px-5 py-2.5 text-sm font-black text-white transition-colors hover:bg-zinc-700 disabled:opacity-60"
            >
              {t("suspend")}
            </button>
          )}
          <button
            type="button"
            disabled={isActing}
            onClick={handleToggleOpen}
            className="cursor-pointer rounded-full border border-[var(--foreground)]/10 bg-[var(--background)] px-5 py-2.5 text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:opacity-60"
          >
            {restaurant.is_open ? t("closeRestaurant") : t("openRestaurant")}
          </button>
        </div>
        <div className="mt-4 flex max-w-sm items-end gap-2">
          <label className="flex-1">
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
              {t("commissionRate")}
            </span>
            <input
              type="number"
              min={0}
              max={100}
              step={0.1}
              value={commissionInput}
              onChange={(event) => setCommissionInput(event.target.value)}
              placeholder="0"
              className={inputClassName}
            />
          </label>
          <button
            type="button"
            disabled={isActing}
            onClick={handleCommission}
            className="cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {tc("save")}
          </button>
        </div>
      </section>

      {/* Images */}
      <section className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
        <h2 className="text-lg font-black text-[var(--foreground)]">{t("images")}</h2>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          {(
            [
              { kind: "logo" as const, url: restaurant.logo_url, label: t("logo") },
              { kind: "cover" as const, url: restaurant.cover_image_url, label: t("cover") },
            ]
          ).map(({ kind, url, label }) => (
            <div key={kind}>
              <p className="mb-2 text-sm font-bold text-[var(--foreground)]">{label}</p>
              {url ? (
                <div className="relative h-32 w-full overflow-hidden rounded-2xl border border-black/5 dark:border-white/8">
                  <Image src={url} alt={label} fill className="object-cover" unoptimized />
                </div>
              ) : (
                <div className="grid h-32 w-full place-items-center rounded-2xl border border-dashed border-[var(--foreground)]/15 text-xs font-bold text-[var(--foreground)]/40">
                  {t("noImage")}
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <label className="cursor-pointer rounded-full bg-[var(--primary-color)] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[var(--primary-hover)]">
                  {url ? t("changeImage") : t("uploadImage")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(event) => {
                      handleImageUpload(kind, event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
                {url && (
                  <button
                    type="button"
                    disabled={isActing}
                    onClick={() => handleImageDelete(kind)}
                    className="cursor-pointer rounded-full border border-red-500 px-4 py-2 text-xs font-bold text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-60"
                  >
                    {t("removeImage")}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-[var(--foreground)]/50">{t("imageHint")}</p>
      </section>

      {/* Edit form */}
      <section className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
        <h2 className="text-lg font-black text-[var(--foreground)]">{t("editDetails")}</h2>
        <form onSubmit={handleSave} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label>
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("name")}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required className={inputClassName} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("phone")}</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required className={inputClassName} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("email")}</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" className={inputClassName} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("city")}</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} required className={inputClassName} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("area")}</span>
            <input value={area} onChange={(e) => setArea(e.target.value)} required className={inputClassName} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("street")}</span>
            <input value={street} onChange={(e) => setStreet(e.target.value)} required className={inputClassName} />
          </label>
          <label className="sm:col-span-2">
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("description")}</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputClassName} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("logoUrl")}</span>
            <input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} className={inputClassName} />
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("coverUrl")}</span>
            <input value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} className={inputClassName} />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isSaving}
              className="cursor-pointer rounded-full bg-[var(--primary-color)] px-6 py-3 text-sm font-black text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              {isSaving ? tc("saving") : tc("save")}
            </button>
          </div>
        </form>
      </section>

      {/* Danger zone */}
      <section className="rounded-3xl border border-red-500/30 bg-red-500/5 p-5 sm:p-6">
        <h2 className="text-lg font-black text-red-600">{t("dangerZone")}</h2>
        <p className="mt-1 text-sm text-[var(--foreground)]/60">{t("deleteWarning")}</p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-4 cursor-pointer rounded-full border-2 border-red-500 px-5 py-2.5 text-sm font-black text-red-600 transition-colors hover:bg-red-500/10"
          >
            {t("deleteRestaurant")}
          </button>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isActing}
              onClick={handleDelete}
              className="cursor-pointer rounded-full bg-red-500 px-5 py-2.5 text-sm font-black text-white transition-colors hover:bg-red-600 disabled:opacity-60"
            >
              {tc("confirm")}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="cursor-pointer rounded-full border border-[var(--foreground)]/10 px-5 py-2.5 text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]"
            >
              {tc("cancel")}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

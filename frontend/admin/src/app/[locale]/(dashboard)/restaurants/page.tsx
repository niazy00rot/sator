"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdAdd, MdChevronLeft, MdChevronRight, MdSearch } from "react-icons/md";
import { useSearchParams } from "next/navigation";

import { Link, useRouter } from "@/i18n/navigation";
import {
  createRestaurant,
  deleteRestaurant,
  listAdminUsers,
  listRestaurantCategories,
  listRestaurants,
  RESTAURANT_STATUSES,
  updateRestaurantStatus,
  type AdminUser,
  type CreateRestaurantInput,
  type Restaurant,
  type RestaurantCategory,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import RestaurantStatusBadge from "@/components/shared/RestaurantStatusBadge";

const PAGE_SIZE = 20;

const inputClassName =
  "w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]";

function RestaurantsPageInner() {
  const t = useTranslations("restaurants");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") ?? "";

  const [statusFilter, setStatusFilter] = useState<string>(initialStatus);
  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actingId, setActingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add-restaurant form state
  const [showForm, setShowForm] = useState(false);
  const [owners, setOwners] = useState<AdminUser[]>([]);
  const [ownersLoaded, setOwnersLoaded] = useState(false);
  const [categories, setCategories] = useState<RestaurantCategory[]>([]);
  const [formOwnerId, setFormOwnerId] = useState("");
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formArea, setFormArea] = useState("");
  const [formStreet, setFormStreet] = useState("");
  const [formBuilding, setFormBuilding] = useState("");
  const [formLatitude, setFormLatitude] = useState("");
  const [formLongitude, setFormLongitude] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formLogoUrl, setFormLogoUrl] = useState("");
  const [formCoverUrl, setFormCoverUrl] = useState("");
  const [formCategoryIds, setFormCategoryIds] = useState<string[]>([]);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await listRestaurants({
        status: statusFilter || undefined,
        q: query || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setRestaurants(result.items);
      setTotal(result.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tc("loadError"));
    }
  }, [statusFilter, query, page, tc]);

  useEffect(() => {
    let active = true;

    const fetchRestaurants = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await listRestaurants({
          status: statusFilter || undefined,
          q: query || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        if (active) {
          setRestaurants(result.items);
          setTotal(result.total);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : tc("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchRestaurants();
    return () => {
      active = false;
    };
  }, [statusFilter, query, page, t, tc]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const statusLabels: Record<string, string> = {
    pending: t("statuses.pending"),
    approved: t("statuses.approved"),
    rejected: t("statuses.rejected"),
    suspended: t("statuses.suspended"),
  };

  const changeFilter = (status: string) => {
    setStatusFilter(status);
    setPage(1);
  };

  const runAction = async (id: string, fn: () => Promise<unknown>) => {
    setActingId(id);
    setActionError("");
    try {
      await fn();
      await load();
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : tc("loadError"));
    } finally {
      setActingId(null);
    }
  };

  const handleStatus = (id: string, status: string) => {
    void runAction(id, () => updateRestaurantStatus(id, { status }));
  };

  const handleDelete = (id: string) => {
    void runAction(id, async () => {
      await deleteRestaurant(id);
      setConfirmDeleteId(null);
    });
  };

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(searchInput.trim());
    setPage(1);
  };

  const openAddForm = () => {
    setFormError("");
    setShowForm(true);
    if (!ownersLoaded) {
      // Owners without a restaurant can't be filtered server-side, so list
      // all restaurant owners; the backend rejects one that already has
      // a restaurant and the error is shown below.
      listAdminUsers({ role: "restaurant_owner", pageSize: 100 })
        .then((result) => {
          setOwners(result.items);
          setOwnersLoaded(true);
        })
        .catch((caught: unknown) => {
          setFormError(caught instanceof Error ? caught.message : tc("loadError"));
        });
      listRestaurantCategories()
        .then((result) => setCategories(result))
        .catch(() => undefined);
    }
  };

  const toggleFormCategory = (id: string) => {
    setFormCategoryIds((current) =>
      current.includes(id) ? current.filter((c) => c !== id) : [...current, id],
    );
  };

  const handleCreate = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    const latitude = formLatitude.trim() === "" ? undefined : Number(formLatitude);
    const longitude = formLongitude.trim() === "" ? undefined : Number(formLongitude);
    if ((latitude !== undefined && Number.isNaN(latitude)) || (longitude !== undefined && Number.isNaN(longitude))) {
      setFormError(tc("loadError"));
      return;
    }
    const input: CreateRestaurantInput = {
      name: formName.trim(),
      phone: formPhone.trim(),
      city: formCity.trim(),
      area: formArea.trim(),
      street: formStreet.trim(),
      description: formDescription.trim() || undefined,
      email: formEmail.trim() || undefined,
      building_number: formBuilding.trim() || undefined,
      latitude,
      longitude,
      logo_url: formLogoUrl.trim() || undefined,
      cover_image_url: formCoverUrl.trim() || undefined,
      category_ids: formCategoryIds,
      owner_id: formOwnerId || undefined,
    };
    setIsSaving(true);
    createRestaurant(input)
      .then((created) => {
        router.push(`/restaurants/${created.id}`);
      })
      .catch((caught: unknown) => {
        setFormError(caught instanceof Error ? caught.message : tc("loadError"));
        setIsSaving(false);
      });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{t("title")}</h1>
          <p className="mt-1 text-sm text-[var(--foreground)]/60">{t("subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={openAddForm}
          className="flex cursor-pointer items-center gap-2 rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
        >
          <MdAdd size={18} />
          {t("addRestaurant")}
        </button>
      </div>

      {showForm && (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
          <h2 className="text-lg font-black text-[var(--foreground)]">{t("newRestaurant")}</h2>
          <form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("owner")}</span>
              <select
                value={formOwnerId}
                onChange={(event) => setFormOwnerId(event.target.value)}
                className={`${inputClassName} cursor-pointer`}
              >
                <option value="">{t("noOwner")}</option>
                {owners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.name} · {owner.email}
                  </option>
                ))}
              </select>
              {ownersLoaded && owners.length === 0 && (
                <span className="mt-2 block rounded-2xl bg-[var(--primary-color)]/10 px-4 py-3 text-sm font-bold text-[var(--primary-color)]">
                  {t("noOwnersHint")}{" "}
                  <Link href="/accounts" className="underline">
                    {t("noOwnersHintLink")}
                  </Link>
                </span>
              )}
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("name")}</span>
              <input value={formName} onChange={(event) => setFormName(event.target.value)} required className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("phone")}</span>
              <input value={formPhone} onChange={(event) => setFormPhone(event.target.value)} required className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("email")}</span>
              <input value={formEmail} onChange={(event) => setFormEmail(event.target.value)} type="email" className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("city")}</span>
              <input value={formCity} onChange={(event) => setFormCity(event.target.value)} required className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("area")}</span>
              <input value={formArea} onChange={(event) => setFormArea(event.target.value)} required className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("street")}</span>
              <input value={formStreet} onChange={(event) => setFormStreet(event.target.value)} required className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("buildingNumber")}</span>
              <input value={formBuilding} onChange={(event) => setFormBuilding(event.target.value)} className={inputClassName} />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label>
                <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("latitude")}</span>
                <input
                  value={formLatitude}
                  onChange={(event) => setFormLatitude(event.target.value)}
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  className={inputClassName}
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("longitude")}</span>
                <input
                  value={formLongitude}
                  onChange={(event) => setFormLongitude(event.target.value)}
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  className={inputClassName}
                />
              </label>
            </div>
            <label className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("description")}</span>
              <textarea value={formDescription} onChange={(event) => setFormDescription(event.target.value)} rows={3} className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("logoUrl")}</span>
              <input value={formLogoUrl} onChange={(event) => setFormLogoUrl(event.target.value)} className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("coverUrl")}</span>
              <input value={formCoverUrl} onChange={(event) => setFormCoverUrl(event.target.value)} className={inputClassName} />
            </label>
            {categories.length > 0 && (
              <div className="sm:col-span-2">
                <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("categories")}</span>
                <div className="flex flex-wrap gap-2">
                  {categories.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => toggleFormCategory(category.id)}
                      className={`cursor-pointer rounded-full px-4 py-2 text-sm font-bold transition-colors ${
                        formCategoryIds.includes(category.id)
                          ? "bg-[var(--primary-color)] text-white"
                          : "bg-[var(--background)] text-[var(--foreground)]/70 hover:text-[var(--foreground)]"
                      }`}
                    >
                      {category.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {formError && (
              <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600 sm:col-span-2">
                {formError}
              </p>
            )}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button
                type="submit"
                disabled={isSaving}
                className="cursor-pointer rounded-full bg-[var(--primary-color)] px-6 py-3 text-sm font-black text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {isSaving ? tc("saving") : tc("save")}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="cursor-pointer rounded-full border border-[var(--foreground)]/10 px-6 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--background)]"
              >
                {tc("cancel")}
              </button>
            </div>
          </form>
        </div>
      )}

      <form onSubmit={submitSearch} className="relative max-w-md">
        <MdSearch className="absolute top-1/2 -translate-y-1/2 text-[var(--foreground)]/40 start-4" size={18} />
        <input
          type="search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder={t("searchPlaceholder")}
          className="w-full rounded-full border border-[var(--foreground)]/10 bg-[var(--surface-color)] px-4 py-2.5 ps-11 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]"
        />
      </form>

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
        {RESTAURANT_STATUSES.map((status) => (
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

      {actionError && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{actionError}</p>
      )}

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
      ) : restaurants.length === 0 ? (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
          <p className="text-sm text-[var(--foreground)]/60">{t("noRestaurants")}</p>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {restaurants.map((restaurant) => (
              <li
                key={restaurant.id}
                className="rounded-3xl border border-black/5 bg-[var(--surface-color)] px-5 py-4 dark:border-white/8"
              >
                <div className="flex flex-wrap items-center gap-4">
                  <Link href={`/restaurants/${restaurant.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-[var(--foreground)] hover:underline">
                      {restaurant.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--foreground)]/50">
                      {restaurant.city}, {restaurant.area} · {restaurant.phone} ·{" "}
                      {formatDateTime(restaurant.created_at, locale)}
                    </p>
                  </Link>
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

                <div className="mt-3 flex flex-wrap gap-2">
                  {restaurant.status === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={actingId === restaurant.id}
                        onClick={() => handleStatus(restaurant.id, "approved")}
                        className="cursor-pointer rounded-full bg-emerald-600 px-4 py-2 text-xs font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {t("approve")}
                      </button>
                      <button
                        type="button"
                        disabled={actingId === restaurant.id}
                        onClick={() => handleStatus(restaurant.id, "rejected")}
                        className="cursor-pointer rounded-full bg-red-500 px-4 py-2 text-xs font-black text-white transition-colors hover:bg-red-600 disabled:opacity-60"
                      >
                        {t("reject")}
                      </button>
                    </>
                  )}
                  {restaurant.status === "approved" && (
                    <button
                      type="button"
                      disabled={actingId === restaurant.id}
                      onClick={() => handleStatus(restaurant.id, "suspended")}
                      className="cursor-pointer rounded-full bg-zinc-600 px-4 py-2 text-xs font-black text-white transition-colors hover:bg-zinc-700 disabled:opacity-60"
                    >
                      {t("suspend")}
                    </button>
                  )}
                  {(restaurant.status === "rejected" || restaurant.status === "suspended") && (
                    <button
                      type="button"
                      disabled={actingId === restaurant.id}
                      onClick={() => handleStatus(restaurant.id, "approved")}
                      className="cursor-pointer rounded-full bg-emerald-600 px-4 py-2 text-xs font-black text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {t("approve")}
                    </button>
                  )}
                  <Link
                    href={`/restaurants/${restaurant.id}`}
                    className="rounded-full border border-[var(--foreground)]/10 px-4 py-2 text-xs font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--background)]"
                  >
                    {t("viewDetails")}
                  </Link>
                  {confirmDeleteId === restaurant.id ? (
                    <>
                      <button
                        type="button"
                        disabled={actingId === restaurant.id}
                        onClick={() => handleDelete(restaurant.id)}
                        className="cursor-pointer rounded-full bg-red-500 px-4 py-2 text-xs font-black text-white transition-colors hover:bg-red-600 disabled:opacity-60"
                      >
                        {tc("confirm")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="cursor-pointer rounded-full border border-[var(--foreground)]/10 px-4 py-2 text-xs font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--background)]"
                      >
                        {tc("cancel")}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(restaurant.id)}
                      className="cursor-pointer rounded-full border-2 border-red-500 px-4 py-2 text-xs font-black text-red-600 transition-colors hover:bg-red-500/10"
                    >
                      {tc("delete")}
                    </button>
                  )}
                </div>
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

export default function RestaurantsPage() {
  const tc = useTranslations("common");
  return (
    <Suspense fallback={<p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>}>
      <RestaurantsPageInner />
    </Suspense>
  );
}

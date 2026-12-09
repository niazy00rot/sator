"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdAdd, MdChevronLeft, MdChevronRight, MdSearch } from "react-icons/md";

import { Link, useRouter } from "@/i18n/navigation";
import {
  createRestaurant,
  deleteRestaurant,
  getRestaurant,
  listRestaurantCategories,
  listRestaurants,
  uploadRestaurantCover,
  uploadRestaurantLogo,
  type CreateRestaurantInput,
  type Restaurant,
  type RestaurantCategory,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";

const PAGE_SIZE = 20;
const CATEGORY_ORDER = ["burgers", "pizza", "paste", "grills", "seafood", "desserts"] as const;

const inputClassName =
  "w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]";

function RestaurantsPageInner() {
  const t = useTranslations("restaurants");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();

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
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formCity, setFormCity] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [restaurantCategories, setRestaurantCategories] = useState<RestaurantCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(false);
  const [categoriesError, setCategoriesError] = useState("");
  const [formLogoFile, setFormLogoFile] = useState<File | null>(null);
  const [formCoverFile, setFormCoverFile] = useState<File | null>(null);
  const [createdRestaurantId, setCreatedRestaurantId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await listRestaurants({
        q: query || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setRestaurants(result.items);
      setTotal(result.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tc("loadError"));
    }
  }, [query, page, tc]);

  useEffect(() => {
    let active = true;

    const fetchRestaurants = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await listRestaurants({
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
  }, [query, page, t, tc]);

  useEffect(() => {
    if (!showForm) return;
    let active = true;

    const fetchCategories = async () => {
      try {
        const categories = await listRestaurantCategories();
        const ordered = CATEGORY_ORDER.map((name) => categories.find((category) => category.name === name));
        if (ordered.some((category) => category === undefined)) {
          throw new Error(t("categoriesUnavailable"));
        }
        if (active) {
          setRestaurantCategories(ordered.filter((category): category is RestaurantCategory => category !== undefined));
        }
      } catch (caught) {
        if (active) {
          setCategoriesError(caught instanceof Error ? caught.message : t("categoriesLoadError"));
        }
      } finally {
        if (active) setIsLoadingCategories(false);
      }
    };

    void fetchCategories();
    return () => {
      active = false;
    };
  }, [showForm, t]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const categoryLabels: Record<string, string> = {
    burgers: t("category_burgers"),
    pizza: t("category_pizza"),
    paste: t("category_paste"),
    grills: t("category_grills"),
    seafood: t("category_seafood"),
    desserts: t("category_desserts"),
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
    setCategoriesError("");
    setIsLoadingCategories(true);
    setCreatedRestaurantId(null);
    setFormEmail("");
    setFormPassword("");
    setFormName("");
    setFormPhone("");
    setFormCity("");
    setFormLocation("");
    setFormDescription("");
    setFormCategoryId("");
    setRestaurantCategories([]);
    setFormLogoFile(null);
    setFormCoverFile(null);
    setShowForm(true);
  };

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (!formCategoryId) {
      setFormError(t("chooseCategory"));
      return;
    }
    const imageFiles = [formLogoFile, formCoverFile].filter((file): file is File => file !== null);
    if (imageFiles.some((file) => file.size > 5 * 1024 * 1024)) {
      setFormError(t("imageTooLarge"));
      return;
    }
    if (imageFiles.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type))) {
      setFormError(t("imageInvalidType"));
      return;
    }
    const input: CreateRestaurantInput = {
      email: formEmail.trim(),
      password: formPassword,
      name: formName.trim(),
      phone: formPhone.trim(),
      city: formCity.trim(),
      location: formLocation.trim(),
      description: formDescription.trim() || undefined,
      category_ids: [formCategoryId],
    };
    setIsSaving(true);
    let createdId: string | null = null;
    try {
      const created = await createRestaurant(input);
      createdId = created.id;
      setCreatedRestaurantId(created.id);

      const uploadErrors: { kind: "logo" | "cover"; reason: string }[] = [];
      if (formLogoFile) {
        try {
          await uploadRestaurantLogo(created.id, formLogoFile);
        } catch (caught) {
          uploadErrors.push({
            kind: "logo",
            reason: caught instanceof Error ? caught.message : tc("loadError"),
          });
        }
      }
      if (formCoverFile) {
        try {
          await uploadRestaurantCover(created.id, formCoverFile);
        } catch (caught) {
          uploadErrors.push({
            kind: "cover",
            reason: caught instanceof Error ? caught.message : tc("loadError"),
          });
        }
      }

      if (uploadErrors.length > 0) {
        try {
          const savedRestaurant = await getRestaurant(created.id);
          const unresolvedErrors = uploadErrors.filter(({ kind }) =>
            kind === "logo" ? !savedRestaurant.logo_url : !savedRestaurant.cover_image_url,
          );
          if (unresolvedErrors.length > 0) {
            const reason = unresolvedErrors
              .map(({ kind, reason: uploadReason }) => `${t(kind)}: ${uploadReason}`)
              .join("; ");
            setFormError(t("imageUploadFailed", { reason }));
            return;
          }
        } catch (caught) {
          const uploadReason = uploadErrors
            .map(({ kind, reason }) => `${t(kind)}: ${reason}`)
            .join("; ");
          const verificationReason = caught instanceof Error ? caught.message : tc("loadError");
          setFormError(
            t("imageUploadFailed", {
              reason: `${uploadReason}; ${t("imageVerificationFailed", { reason: verificationReason })}`,
            }),
          );
          return;
        }
      }

      router.push(`/restaurants/${created.id}`);
    } catch (caught) {
      const reason = caught instanceof Error ? caught.message : tc("loadError");
      setFormError(createdId ? t("imageUploadFailed", { reason }) : reason);
    } finally {
      setIsSaving(false);
    }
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
          disabled={showForm}
          className="flex cursor-pointer items-center gap-2 rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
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
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("email")}</span>
              <input
                type="email"
                value={formEmail}
                onChange={(event) => setFormEmail(event.target.value)}
                required
                className={inputClassName}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("password")}</span>
              <input
                type="password"
                value={formPassword}
                onChange={(event) => setFormPassword(event.target.value)}
                required
                minLength={8}
                maxLength={72}
                className={inputClassName}
              />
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
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("city")}</span>
              <input value={formCity} onChange={(event) => setFormCity(event.target.value)} required className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("location")}</span>
              <input
                value={formLocation}
                onChange={(event) => setFormLocation(event.target.value)}
                required
                maxLength={1000}
                className={inputClassName}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("category")}</span>
              <select
                value={formCategoryId}
                onChange={(event) => setFormCategoryId(event.target.value)}
                required
                disabled={isLoadingCategories || categoriesError !== ""}
                className={inputClassName}
              >
                <option value="" disabled>
                  {isLoadingCategories ? t("loadingCategories") : t("chooseCategory")}
                </option>
                {restaurantCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {categoryLabels[category.name] ?? category.name}
                  </option>
                ))}
              </select>
            </label>
            {categoriesError && (
              <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600 sm:col-span-2">
                {categoriesError}
              </p>
            )}
            <label className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("description")}</span>
              <textarea value={formDescription} onChange={(event) => setFormDescription(event.target.value)} rows={3} className={inputClassName} />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("logo")}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setFormLogoFile(event.target.files?.[0] ?? null)}
                className={inputClassName}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("cover")}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setFormCoverFile(event.target.files?.[0] ?? null)}
                className={inputClassName}
              />
            </label>
            <p className="text-xs text-[var(--foreground)]/50 sm:col-span-2">{t("imageHint")}</p>
            {formError && (
              <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600 sm:col-span-2">
                {formError}
              </p>
            )}
            {createdRestaurantId && formError && (
              <Link
                href={`/restaurants/${createdRestaurantId}`}
                className="text-sm font-bold text-[var(--primary-color)] underline sm:col-span-2"
              >
                {t("continueToRestaurant")}
              </Link>
            )}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button
                type="submit"
                disabled={isSaving || createdRestaurantId !== null || !formCategoryId || categoriesError !== ""}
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
                      {restaurant.city}, {restaurant.location} · {restaurant.phone} ·{" "}
                      {formatDateTime(restaurant.created_at, locale)}
                    </p>
                  </Link>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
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

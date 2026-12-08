"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdChevronLeft, MdChevronRight, MdSearch } from "react-icons/md";
import { useSearchParams } from "next/navigation";

import { Link } from "@/i18n/navigation";
import {
  deleteRestaurant,
  listRestaurants,
  RESTAURANT_STATUSES,
  updateRestaurantStatus,
  type Restaurant,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import RestaurantStatusBadge from "@/components/shared/RestaurantStatusBadge";

const PAGE_SIZE = 20;

function RestaurantsPageInner() {
  const t = useTranslations("restaurants");
  const tc = useTranslations("common");
  const locale = useLocale();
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-sm text-[var(--foreground)]/60">{t("subtitle")}</p>
      </div>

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

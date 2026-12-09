"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdChevronLeft, MdChevronRight, MdSearch } from "react-icons/md";

import { listAdminUsers, type AdminUser } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

const PAGE_SIZE = 20;

export default function CustomersPage() {
  const t = useTranslations("customers");
  const tc = useTranslations("common");
  const locale = useLocale();

  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [customers, setCustomers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const result = await listAdminUsers({
        role: "customer",
        search: query || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setCustomers(result.items);
      setTotal(result.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("loadError"));
    }
  }, [page, query, t]);

  useEffect(() => {
    let active = true;

    const fetchCustomers = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await listAdminUsers({
          role: "customer",
          search: query || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        if (active) {
          setCustomers(result.items);
          setTotal(result.total);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : t("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchCustomers();
    return () => {
      active = false;
    };
  }, [page, query, t]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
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

      <p className="text-sm font-bold text-[var(--foreground)]/60">{t("totalCustomers", { count: total })}</p>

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
      ) : customers.length === 0 ? (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
          <p className="text-sm text-[var(--foreground)]/60">{t("noCustomers")}</p>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {customers.map((customer) => (
              <li
                key={customer.id}
                className="rounded-3xl border border-black/5 bg-[var(--surface-color)] px-5 py-4 dark:border-white/8"
              >
                <div className="flex flex-wrap items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-[var(--foreground)]">{customer.name}</p>
                    <p className="mt-0.5 truncate text-xs text-[var(--foreground)]/50">{customer.email}</p>
                    <p className="mt-1 text-sm text-[var(--foreground)]/70">
                      {customer.phone || t("noPhone")}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-black ${
                      customer.is_active
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-black/10 text-[var(--foreground)]/70"
                    }`}
                  >
                    {customer.is_active ? t("active") : t("inactive")}
                  </span>
                  <span className="text-xs text-[var(--foreground)]/50">
                    {t("joinedAt")}: {formatDateTime(customer.created_at, locale)}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:opacity-40"
              aria-label={t("previousPage")}
            >
              {locale === "ar" ? <MdChevronRight size={20} /> : <MdChevronLeft size={20} />}
            </button>
            <p className="text-sm font-bold text-[var(--foreground)]/70">
              {t("page")} {page} {t("of")} {totalPages}
            </p>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              className="grid size-10 cursor-pointer place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:opacity-40"
              aria-label={t("nextPage")}
            >
              {locale === "ar" ? <MdChevronLeft size={20} /> : <MdChevronRight size={20} />}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

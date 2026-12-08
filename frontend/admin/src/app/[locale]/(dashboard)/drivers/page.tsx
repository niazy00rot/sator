"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { MdChevronLeft, MdChevronRight, MdDirectionsBike } from "react-icons/md";
import { useLocale } from "next-intl";

import { listDrivers, type Driver } from "@/lib/api";

const PAGE_SIZE = 20;

export default function DriversPage() {
  const t = useTranslations("drivers");
  const tc = useTranslations("common");
  const locale = useLocale();

  const [page, setPage] = useState(1);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await listDrivers(page, PAGE_SIZE);
      setDrivers(result.items);
      setTotal(result.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("loadError"));
    }
  }, [page, t]);

  useEffect(() => {
    let active = true;

    const fetchDrivers = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await listDrivers(page, PAGE_SIZE);
        if (active) {
          setDrivers(result.items);
          setTotal(result.total);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : t("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchDrivers();
    return () => {
      active = false;
    };
  }, [page, t]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-sm text-[var(--foreground)]/60">{t("subtitle")}</p>
      </div>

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
      ) : drivers.length === 0 ? (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
          <MdDirectionsBike size={40} className="mx-auto text-[var(--primary-color)]" />
          <p className="mt-3 text-sm text-[var(--foreground)]/60">{t("noDrivers")}</p>
        </div>
      ) : (
        <>
          <p className="text-sm font-bold text-[var(--foreground)]/60">
            {t("totalDrivers", { count: total })}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {drivers.map((driver) => (
              <li
                key={driver.id}
                className="rounded-3xl border border-black/5 bg-[var(--surface-color)] px-5 py-4 dark:border-white/8"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                    <MdDirectionsBike size={22} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black text-[var(--foreground)]">{driver.name}</p>
                    <p className="truncate text-xs text-[var(--foreground)]/50">{driver.email}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-[var(--foreground)]/70">
                  <span dir="ltr" className="font-bold text-[var(--foreground)]">
                    {driver.phone}
                  </span>
                </p>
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

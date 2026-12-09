"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdAdd, MdChevronLeft, MdChevronRight, MdDirectionsBike, MdSearch } from "react-icons/md";

import { ApiError, createAdminUser, listAdminUsers, updateAdminUser, type AdminUser } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

const PAGE_SIZE = 20;

const inputClassName =
  "w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]";

export default function DriversPage() {
  const t = useTranslations("drivers");
  const tc = useTranslations("common");
  const locale = useLocale();

  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [drivers, setDrivers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingDriver, setEditingDriver] = useState<AdminUser | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const result = await listAdminUsers({
        role: "delivery_man",
        search: query || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setDrivers(result.items);
      setTotal(result.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("loadError"));
    }
  }, [page, query, t]);

  useEffect(() => {
    let active = true;

    const fetchDrivers = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await listAdminUsers({
          role: "delivery_man",
          search: query || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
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
  }, [page, query, t]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const openAddForm = () => {
    setEditingDriver(null);
    setFormName("");
    setFormEmail("");
    setFormPassword("");
    setFormPhone("");
    setFormActive(true);
    setFormError("");
    setActionSuccess("");
    setShowForm(true);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const openEditForm = (driver: AdminUser) => {
    setEditingDriver(driver);
    setFormName(driver.name);
    setFormEmail(driver.email);
    setFormPassword("");
    setFormPhone(driver.phone ?? "");
    setFormActive(driver.is_active);
    setFormError("");
    setActionSuccess("");
    setShowForm(true);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingDriver(null);
    setFormError("");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setActionSuccess("");
    setIsSaving(true);

    try {
      if (editingDriver) {
        await updateAdminUser(editingDriver.id, {
          name: formName.trim(),
          email: formEmail.trim(),
          phone: formPhone.trim() || null,
          is_active: formActive,
        });
        setActionSuccess(t("saved"));
      } else {
        await createAdminUser({
          name: formName.trim(),
          email: formEmail.trim(),
          password: formPassword,
          phone: formPhone.trim() || undefined,
          role: "delivery_man",
        });
        setActionSuccess(t("created"));
      }
      closeForm();
      await load();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        setFormError(t("emailInUse"));
      } else {
        setFormError(caught instanceof Error ? caught.message : t("loadError"));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(searchInput.trim());
    setPage(1);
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
          {t("addDriver")}
        </button>
      </div>

      {actionSuccess && (
        <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-600">{actionSuccess}</p>
      )}

      {showForm && (
        <div
          ref={formRef}
          className="scroll-mt-6 rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8"
        >
          <h2 className="text-lg font-black text-[var(--foreground)]">
            {editingDriver ? t("editDriver") : t("newDriver")}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("name")}</span>
              <input
                value={formName}
                onChange={(event) => setFormName(event.target.value)}
                required
                className={inputClassName}
              />
            </label>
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
            {!editingDriver && (
              <label>
                <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("password")}</span>
                <input
                  type="password"
                  value={formPassword}
                  onChange={(event) => setFormPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                  className={inputClassName}
                />
              </label>
            )}
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("phone")}</span>
              <input
                type="tel"
                value={formPhone}
                onChange={(event) => setFormPhone(event.target.value)}
                className={inputClassName}
              />
            </label>
            {editingDriver && (
              <label className="flex items-center gap-3 rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(event) => setFormActive(event.target.checked)}
                  className="size-5 cursor-pointer accent-[var(--primary-color)]"
                />
                <span className="text-sm font-bold text-[var(--foreground)]">{t("activeDriver")}</span>
              </label>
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
                onClick={closeForm}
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

      <p className="text-sm font-bold text-[var(--foreground)]/60">{t("totalDrivers", { count: total })}</p>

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
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {drivers.map((driver) => (
              <li
                key={driver.id}
                className="rounded-3xl border border-black/5 bg-[var(--surface-color)] px-5 py-4 dark:border-white/8"
              >
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
                    <MdDirectionsBike size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-[var(--foreground)]">{driver.name}</p>
                    <p className="truncate text-xs text-[var(--foreground)]/50">{driver.email}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                      driver.is_active
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-black/10 text-[var(--foreground)]/70"
                    }`}
                  >
                    {driver.is_active ? t("active") : t("inactive")}
                  </span>
                </div>
                <p className="mt-3 text-sm text-[var(--foreground)]/70">
                  <span dir="ltr" className="font-bold text-[var(--foreground)]">
                    {driver.phone || t("noPhone")}
                  </span>
                </p>
                <p className="mt-1 text-xs text-[var(--foreground)]/50">
                  {t("createdAt")}: {formatDateTime(driver.created_at, locale)}
                </p>
                <button
                  type="button"
                  onClick={() => openEditForm(driver)}
                  className="mt-3 cursor-pointer rounded-full border border-[var(--foreground)]/10 px-4 py-2 text-xs font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--background)]"
                >
                  {tc("edit")}
                </button>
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

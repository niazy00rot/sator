"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MdAdd, MdChevronLeft, MdChevronRight, MdSearch } from "react-icons/md";

import {
  ApiError,
  ADMIN_USER_ROLES,
  createAdminUser,
  listAdminUsers,
  updateAdminUser,
  type AdminUser,
  type AdminUserRole,
} from "@/lib/api";
import { useAdmin } from "@/lib/admin-context";
import { formatDateTime } from "@/lib/format";

const PAGE_SIZE = 20;

const inputClassName =
  "w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]";

const selectClassName = `${inputClassName} cursor-pointer`;

const roleBadgeClass: Record<string, string> = {
  admin: "bg-[var(--primary-color)]/10 text-[var(--primary-color)]",
  restaurant_owner: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  delivery_man: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  customer: "bg-black/10 text-[var(--foreground)]/70",
};

export default function AccountsPage() {
  const t = useTranslations("accounts");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { user: currentUser } = useAdmin();

  const [roleFilter, setRoleFilter] = useState<string>("");
  const [query, setQuery] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [actingId, setActingId] = useState<string | null>(null);

  // Add / edit form state. editingUser null means "add" mode.
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formRole, setFormRole] = useState<AdminUserRole>("customer");
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const result = await listAdminUsers({
        role: roleFilter || undefined,
        search: query || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setUsers(result.items);
      setTotal(result.total);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tc("loadError"));
    }
  }, [roleFilter, query, page, tc]);

  useEffect(() => {
    let active = true;

    const fetchUsers = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await listAdminUsers({
          role: roleFilter || undefined,
          search: query || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        if (active) {
          setUsers(result.items);
          setTotal(result.total);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : tc("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchUsers();
    return () => {
      active = false;
    };
  }, [roleFilter, query, page, t, tc]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const roleLabels: Record<string, string> = {
    admin: t("roles.admin"),
    restaurant_owner: t("roles.restaurant_owner"),
    delivery_man: t("roles.delivery_man"),
    customer: t("roles.customer"),
  };

  const changeFilter = (role: string) => {
    setRoleFilter(role);
    setPage(1);
  };

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(searchInput.trim());
    setPage(1);
  };

  const openAddForm = () => {
    setEditingUser(null);
    setFormName("");
    setFormEmail("");
    setFormPassword("");
    setFormPhone("");
    setFormRole("customer");
    setFormActive(true);
    setFormError("");
    setShowForm(true);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const openEditForm = (user: AdminUser) => {
    setEditingUser(user);
    setFormName(user.name);
    setFormEmail(user.email);
    setFormPassword("");
    setFormPhone(user.phone ?? "");
    setFormRole((ADMIN_USER_ROLES as string[]).includes(user.role) ? (user.role as AdminUserRole) : "customer");
    setFormActive(user.is_active);
    setFormError("");
    setShowForm(true);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingUser(null);
    setFormError("");
  };

  const isSelf = editingUser !== null && editingUser.id === currentUser.id;

  const handleSubmitForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    setIsSaving(true);
    const done = (message: string) => {
      setIsSaving(false);
      setActionSuccess(message);
      closeForm();
      void load();
    };
    const failed = (caught: unknown) => {
      setIsSaving(false);
      if (caught instanceof ApiError && caught.status === 409) {
        setFormError(t("emailInUse"));
      } else if (caught instanceof ApiError && caught.status === 403) {
        setFormError(t("selfChangeForbidden"));
      } else {
        setFormError(caught instanceof Error ? caught.message : tc("loadError"));
      }
    };
    if (editingUser) {
      const input: Parameters<typeof updateAdminUser>[1] = {
        name: formName.trim(),
        email: formEmail.trim(),
        phone: formPhone.trim() || null,
      };
      // The backend forbids changing your own role or deactivating
      // yourself; the fields are disabled for self, so don't send them.
      if (!isSelf) {
        input.role = formRole;
        input.is_active = formActive;
      }
      updateAdminUser(editingUser.id, input).then(() => done(t("saved"))).catch(failed);
    } else {
      createAdminUser({
        name: formName.trim(),
        email: formEmail.trim(),
        password: formPassword,
        phone: formPhone.trim() || undefined,
        role: formRole,
      })
        .then(() => done(t("created")))
        .catch(failed);
    }
  };

  const runAction = async (id: string, fn: () => Promise<unknown>) => {
    setActingId(id);
    setActionError("");
    setActionSuccess("");
    try {
      await fn();
      await load();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 403) {
        setActionError(t("selfChangeForbidden"));
      } else {
        setActionError(caught instanceof Error ? caught.message : tc("loadError"));
      }
    } finally {
      setActingId(null);
    }
  };

  const handleToggleActive = (user: AdminUser) => {
    void runAction(user.id, () => updateAdminUser(user.id, { is_active: !user.is_active }));
  };

  const roleTabs: { value: string; label: string }[] = [
    { value: "", label: tc("all") },
    { value: "admin", label: t("tabs.admins") },
    { value: "restaurant_owner", label: t("tabs.owners") },
    { value: "delivery_man", label: t("tabs.delivery") },
    { value: "customer", label: t("tabs.customers") },
  ];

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
          {t("addAccount")}
        </button>
      </div>

      {showForm && (
        <div
          ref={formRef}
          className="scroll-mt-6 rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8"
        >
          <h2 className="text-lg font-black text-[var(--foreground)]">
            {editingUser ? t("editAccount") : t("newAccount")}
          </h2>
          <form onSubmit={handleSubmitForm} className="mt-4 grid gap-4 sm:grid-cols-2">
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
                value={formEmail}
                onChange={(event) => setFormEmail(event.target.value)}
                type="email"
                required
                className={inputClassName}
              />
            </label>
            {!editingUser && (
              <label>
                <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("password")}</span>
                <input
                  value={formPassword}
                  onChange={(event) => setFormPassword(event.target.value)}
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder={t("passwordHint")}
                  className={inputClassName}
                />
              </label>
            )}
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("phone")}</span>
              <input
                value={formPhone}
                onChange={(event) => setFormPhone(event.target.value)}
                type="tel"
                className={inputClassName}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("role")}</span>
              <select
                value={formRole}
                onChange={(event) => setFormRole(event.target.value as AdminUserRole)}
                disabled={isSelf}
                className={`${selectClassName} disabled:opacity-50`}
              >
                {ADMIN_USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {roleLabels[role] ?? role}
                  </option>
                ))}
              </select>
              {isSelf && <span className="mt-1 block text-xs text-[var(--foreground)]/50">{t("selfRoleHint")}</span>}
            </label>
            {editingUser && (
              <label className="flex items-center gap-3 rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(event) => setFormActive(event.target.checked)}
                  disabled={isSelf}
                  className="size-5 cursor-pointer accent-[var(--primary-color)] disabled:opacity-50"
                />
                <span className="text-sm font-bold text-[var(--foreground)]">{t("activeAccount")}</span>
              </label>
            )}
            {isSelf && editingUser && (
              <p className="-mt-2 text-xs text-[var(--foreground)]/50 sm:col-span-2">{t("selfActiveHint")}</p>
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

      <div className="flex flex-wrap gap-2">
        {roleTabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => changeFilter(tab.value)}
            className={`cursor-pointer rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              roleFilter === tab.value
                ? "bg-[var(--primary-color)] text-white"
                : "bg-[var(--surface-color)] text-[var(--foreground)]/70 hover:text-[var(--foreground)]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionError && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{actionError}</p>
      )}
      {actionSuccess && (
        <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-600">{actionSuccess}</p>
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
      ) : users.length === 0 ? (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
          <p className="text-sm text-[var(--foreground)]/60">{t("noAccounts")}</p>
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {users.map((user) => (
              <li
                key={user.id}
                className="rounded-3xl border border-black/5 bg-[var(--surface-color)] px-5 py-4 dark:border-white/8"
              >
                <div className="flex flex-wrap items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-[var(--foreground)]">
                      {user.name}
                      {user.id === currentUser.id && (
                        <span className="ms-2 text-xs font-bold text-[var(--primary-color)]">({t("you")})</span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--foreground)]/50">
                      {user.email}
                      {user.phone ? ` · ${user.phone}` : ""} · {formatDateTime(user.created_at, locale)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-black ${roleBadgeClass[user.role] ?? "bg-black/10 text-[var(--foreground)]/70"}`}
                  >
                    {roleLabels[user.role] ?? user.role}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-black ${
                      user.is_active
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-black/10 text-[var(--foreground)]/70"
                    }`}
                  >
                    {user.is_active ? t("active") : t("inactive")}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(user)}
                    className="cursor-pointer rounded-full border border-[var(--foreground)]/10 px-4 py-2 text-xs font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--background)]"
                  >
                    {tc("edit")}
                  </button>
                  <button
                    type="button"
                    disabled={actingId === user.id || (user.id === currentUser.id && user.is_active)}
                    onClick={() => handleToggleActive(user)}
                    className={`cursor-pointer rounded-full px-4 py-2 text-xs font-black text-white transition-colors disabled:opacity-60 ${
                      user.is_active
                        ? "bg-zinc-600 hover:bg-zinc-700"
                        : "bg-emerald-600 hover:bg-emerald-700"
                    }`}
                  >
                    {user.is_active ? t("deactivate") : t("activate")}
                  </button>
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

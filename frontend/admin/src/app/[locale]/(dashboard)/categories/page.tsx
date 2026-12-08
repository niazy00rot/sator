"use client";

import { FormEvent, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { MdAdd, MdDelete } from "react-icons/md";

import {
  createRestaurantCategory,
  deleteRestaurantCategory,
  listRestaurantCategories,
  type RestaurantCategory,
} from "@/lib/api";

export default function CategoriesPage() {
  const t = useTranslations("categories");
  const tc = useTranslations("common");

  const [categories, setCategories] = useState<RestaurantCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchCategories = async () => {
      setIsLoading(true);
      setError("");
      try {
        const result = await listRestaurantCategories();
        if (active) setCategories(result);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : tc("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchCategories();
    return () => {
      active = false;
    };
  }, [t, tc]);

  const handleAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setIsAdding(true);
    setAddError("");
    createRestaurantCategory(trimmed)
      .then((created) => {
        setCategories((current) => [...current, created]);
        setName("");
      })
      .catch((caught: unknown) => {
        setAddError(caught instanceof Error ? caught.message : t("addError"));
      })
      .finally(() => setIsAdding(false));
  };

  const handleDelete = (id: string) => {
    setDeletingId(id);
    deleteRestaurantCategory(id)
      .then(() => {
        setCategories((current) => current.filter((c) => c.id !== id));
        setConfirmDeleteId(null);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : t("deleteError"));
      })
      .finally(() => setDeletingId(null));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{t("title")}</h1>
        <p className="mt-1 text-sm text-[var(--foreground)]/60">{t("subtitle")}</p>
      </div>

      <form
        onSubmit={handleAdd}
        className="flex max-w-md flex-wrap items-end gap-2 rounded-3xl border border-black/5 bg-[var(--surface-color)] p-4 dark:border-white/8"
      >
        <label className="min-w-0 flex-1">
          <span className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("name")}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("namePlaceholder")}
            className="w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]"
          />
        </label>
        <button
          type="submit"
          disabled={isAdding || !name.trim()}
          className="flex cursor-pointer items-center gap-2 rounded-full bg-[var(--primary-color)] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
        >
          <MdAdd size={18} />
          {t("add")}
        </button>
      </form>
      {addError && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{addError}</p>
      )}

      {isLoading ? (
        <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>
      ) : error ? (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{error}</p>
      ) : categories.length === 0 ? (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
          <p className="text-sm text-[var(--foreground)]/60">{t("noCategories")}</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <li
              key={category.id}
              className="flex items-center justify-between gap-3 rounded-3xl border border-black/5 bg-[var(--surface-color)] px-5 py-4 dark:border-white/8"
            >
              <p className="min-w-0 truncate text-sm font-black text-[var(--foreground)]">{category.name}</p>
              {confirmDeleteId === category.id ? (
                <span className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={deletingId === category.id}
                    onClick={() => handleDelete(category.id)}
                    className="cursor-pointer rounded-full bg-red-500 px-3 py-1.5 text-xs font-black text-white disabled:opacity-60"
                  >
                    {tc("confirm")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="cursor-pointer rounded-full border border-[var(--foreground)]/10 px-3 py-1.5 text-xs font-bold text-[var(--foreground)]"
                  >
                    {tc("cancel")}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(category.id)}
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border border-red-500/40 text-red-600 transition-colors hover:bg-red-500/10"
                  aria-label={t("deleteCategory")}
                >
                  <MdDelete size={18} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

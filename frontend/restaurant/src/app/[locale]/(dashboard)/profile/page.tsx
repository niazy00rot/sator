"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";

import { useRestaurant } from "@/lib/restaurant-context";
import {
  ApiError,
  changePassword,
  createRestaurant,
  deleteRestaurantCover,
  deleteRestaurantLogo,
  listRestaurantCategories,
  updateRestaurant,
  uploadRestaurantCover,
  uploadRestaurantLogo,
  validateImageFile,
  type UpdateRestaurantInput,
  type RestaurantCategory,
} from "@/lib/api";

const CATEGORY_ORDER = ["burgers", "pizza", "paste", "grills", "seafood", "desserts"] as const;

type FormState = {
  name: string;
  description: string;
  phone: string;
  city: string;
  location: string;
  categoryId: string;
};

const emptyForm: FormState = {
  name: "",
  description: "",
  phone: "",
  city: "",
  location: "",
  categoryId: "",
};

export default function ProfilePage() {
  const t = useTranslations("profile");
  const tc = useTranslations("common");
  const { restaurant, isLoading, error: contextError, refreshRestaurants } = useRestaurant();

  const [form, setForm] = useState<FormState | null>(null);
  const [categories, setCategories] = useState<RestaurantCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uploadingImage, setUploadingImage] = useState<"logo" | "cover" | null>(null);
  const [imageError, setImageError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const categoryLabels: Record<string, string> = {
    burgers: t("category_burgers"),
    pizza: t("category_pizza"),
    paste: t("category_paste"),
    grills: t("category_grills"),
    seafood: t("category_seafood"),
    desserts: t("category_desserts"),
  };

  useEffect(() => {
    let active = true;
    const fetchCategories = async () => {
      try {
        const result = await listRestaurantCategories();
        const ordered = CATEGORY_ORDER.map((name) => result.find((category) => category.name === name));
        if (ordered.some((category) => category === undefined)) {
          throw new Error(t("categoriesUnavailable"));
        }
        if (active) {
          setCategories(ordered.filter((category): category is RestaurantCategory => category !== undefined));
        }
      } catch (caught) {
        if (active) setCategoriesError(caught instanceof Error ? caught.message : t("categoriesLoadError"));
      } finally {
        if (active) setIsLoadingCategories(false);
      }
    };

    void fetchCategories();
    return () => {
      active = false;
    };
  }, [t]);

  const formValue: FormState =
    form ??
    (restaurant
      ? {
          name: restaurant.name,
          description: restaurant.description ?? "",
          phone: restaurant.phone,
          city: restaurant.city,
          location: restaurant.location,
          categoryId: restaurant.categories[0]?.id ?? "",
        }
      : emptyForm);

  const setField = (field: keyof FormState, value: string) => {
    setForm({ ...formValue, [field]: value });
  };

  const handleSave = async () => {
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      if (!formValue.categoryId) {
        setError(categoriesError || t("chooseCategory"));
        return;
      }
      if (restaurant) {
        const input: UpdateRestaurantInput = {
          name: formValue.name.trim() || undefined,
          description: formValue.description.trim(),
          phone: formValue.phone.trim() || undefined,
          city: formValue.city.trim() || undefined,
          location: formValue.location.trim() || undefined,
          category_ids: [formValue.categoryId],
        };
        await updateRestaurant(restaurant.id, input);
      } else {
        if (!formValue.name.trim() || !formValue.phone.trim() || !formValue.city.trim() || !formValue.location.trim()) {
          setError(t("missingFields"));
          return;
        }
        await createRestaurant({
          name: formValue.name.trim(),
          phone: formValue.phone.trim(),
          city: formValue.city.trim(),
          location: formValue.location.trim(),
          description: formValue.description.trim() || undefined,
          category_ids: [formValue.categoryId],
        });
      }
      setNotice(t("saved"));
      setForm(null);
      await refreshRestaurants();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tc("loadError"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = async (kind: "logo" | "cover", file: File | undefined) => {
    if (!restaurant || !file) return;
    // Reject a bad file before uploading it: the backend only accepts
    // JPEG/PNG/WebP up to 5 MB and would reject it after a full upload.
    const invalid = validateImageFile(file);
    if (invalid === "too_large") {
      setImageError(t("imageTooLarge"));
      return;
    }
    if (invalid === "invalid_type") {
      setImageError(t("imageInvalidType"));
      return;
    }
    setUploadingImage(kind);
    setImageError("");
    setNotice("");
    try {
      if (kind === "logo") {
        await uploadRestaurantLogo(restaurant.id, file);
      } else {
        await uploadRestaurantCover(restaurant.id, file);
      }
      setNotice(t("imageUploaded"));
      setForm(null);
      await refreshRestaurants();
    } catch (caught) {
      // 503 means the backend has no Cloudinary config: say so plainly
      // instead of showing the raw backend error string.
      if (caught instanceof ApiError && caught.status === 503) {
        setImageError(t("imageUploadNotConfigured"));
      } else {
        setImageError(caught instanceof Error ? caught.message : tc("loadError"));
      }
    } finally {
      setUploadingImage(null);
    }
  };

  const handleImageDelete = async (kind: "logo" | "cover") => {
    if (!restaurant) return;
    setUploadingImage(kind);
    setImageError("");
    setNotice("");
    try {
      if (kind === "logo") {
        await deleteRestaurantLogo(restaurant.id);
      } else {
        await deleteRestaurantCover(restaurant.id);
      }
      setNotice(t("imageRemoved"));
      setForm(null);
      await refreshRestaurants();
    } catch (caught) {
      setImageError(caught instanceof Error ? caught.message : tc("loadError"));
    } finally {
      setUploadingImage(null);
    }
  };

  const handleChangePassword = async () => {
    setPasswordError("");
    setPasswordNotice("");
    if (!currentPassword) {
      setPasswordError(t("changePassword.currentRequired"));
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError(t("changePassword.tooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError(t("changePassword.mismatch"));
      return;
    }
    setIsChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordNotice(t("changePassword.success"));
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (caught) {
      // A 401 here means the current password is wrong (apiFetch never
      // bounces to /login for this endpoint).
      if (caught instanceof ApiError && caught.status === 401) {
        setPasswordError(t("changePassword.currentWrong"));
      } else {
        setPasswordError(caught instanceof Error ? caught.message : tc("loadError"));
      }
    } finally {
      setIsChangingPassword(false);
    }
  };

  const inputClassName =
    "w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]";

  const field = (
    label: string,
    fieldName: keyof FormState,
    placeholder = "",
    type = "text",
  ) => (
    <div>
      <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{label}</label>
      <input
        type={type}
        value={formValue[fieldName]}
        onChange={(event) => setField(fieldName, event.target.value)}
        placeholder={placeholder}
        className={inputClassName}
      />
    </div>
  );

  const imageBlock = (kind: "logo" | "cover", label: string, imageUrl: string | null) => (
    <div>
      <p className="mb-1.5 text-sm font-bold text-[var(--foreground)]">{label}</p>
      {imageUrl ? (
        <div className="overflow-hidden rounded-2xl border border-[var(--foreground)]/10">
          <Image
            src={imageUrl}
            alt={label}
            width={kind === "logo" ? 160 : 480}
            height={kind === "logo" ? 160 : 180}
            unoptimized
            className={kind === "logo" ? "h-40 w-40 object-cover" : "h-44 w-full object-cover"}
          />
        </div>
      ) : (
        <div className="flex h-24 items-center justify-center rounded-2xl border border-dashed border-[var(--foreground)]/15 text-sm text-[var(--foreground)]/40">
          {tc("noResults")}
        </div>
      )}
      <p className="mt-2 text-xs text-[var(--foreground)]/50">{t("imageHint")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="cursor-pointer rounded-full bg-[var(--primary-color)] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]">
          {uploadingImage === kind ? t("uploadingImage") : imageUrl ? t("changeImage") : t("uploadImage")}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploadingImage !== null}
            onChange={(event) => {
              void handleImageUpload(kind, event.target.files?.[0]);
              event.target.value = "";
            }}
            className="hidden"
          />
        </label>
        {imageUrl && (
          <button
            type="button"
            disabled={uploadingImage !== null}
            onClick={() => void handleImageDelete(kind)}
            className="cursor-pointer rounded-full border border-red-500 px-4 py-2 text-sm font-bold text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-60"
          >
            {t("removeImage")}
          </button>
        )}
      </div>
    </div>
  );

  if (isLoading) {
    return <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>;
  }

  if (contextError && !restaurant) {
    return (
      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-6 text-center dark:border-white/8">
        <p className="text-sm font-bold text-red-600">{contextError}</p>
        <button
          type="button"
          onClick={() => void refreshRestaurants()}
          className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
        >
          {tc("retry")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">
          {restaurant ? t("title") : t("createTitle")}
        </h1>
        <p className="mt-1 text-sm text-[var(--foreground)]/60">
          {restaurant ? t("subtitle") : t("createDescription")}
        </p>
      </div>

      {error && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{error}</p>
      )}
      {imageError && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{imageError}</p>
      )}
      {notice && (
        <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-600">{notice}</p>
      )}

      {restaurant && (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
          <div className="grid gap-6 sm:grid-cols-2">
            {imageBlock("logo", t("logo"), restaurant.logo_url)}
            {imageBlock("cover", t("cover"), restaurant.cover_image_url)}
          </div>
        </div>
      )}

      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
        <div className="grid gap-4 sm:grid-cols-2">
          {field(t("name"), "name")}
          {field(t("phone"), "phone", "", "tel")}
          {field(t("city"), "city")}
          {field(t("location"), "location")}
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">{t("category")}</label>
            <select
              value={formValue.categoryId}
              onChange={(event) => setField("categoryId", event.target.value)}
              required
              disabled={isLoadingCategories || categories.length === 0 || categoriesError !== ""}
              className={inputClassName}
            >
              <option value="" disabled>
                {isLoadingCategories ? t("loadingCategories") : t("chooseCategory")}
              </option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {categoryLabels[category.name] ?? category.name}
                </option>
              ))}
            </select>
            {categoriesError && <p className="mt-1 text-xs font-bold text-red-600">{categoriesError}</p>}
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
              {t("description")}
            </label>
            <textarea
              value={formValue.description}
              onChange={(event) => setField("description", event.target.value)}
              rows={3}
              className={`${inputClassName} resize-none`}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isSaving || isLoadingCategories || categoriesError !== "" || categories.length === 0}
          onClick={() => void handleSave()}
          className="mt-6 cursor-pointer rounded-full bg-[var(--primary-color)] px-6 py-3 text-sm font-black text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
        >
          {isSaving ? tc("saving") : restaurant ? tc("save") : t("create")}
        </button>
      </div>

      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
        <h2 className="text-lg font-black text-[var(--foreground)]">{t("changePassword.title")}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
              {t("changePassword.currentPassword")}
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
              {t("changePassword.newPassword")}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
              {t("changePassword.confirmPassword")}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className={inputClassName}
            />
          </div>
        </div>
        {passwordError && (
          <p className="mt-4 rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">
            {passwordError}
          </p>
        )}
        {passwordNotice && (
          <p className="mt-4 rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-600">
            {passwordNotice}
          </p>
        )}
        <button
          type="button"
          disabled={isChangingPassword}
          onClick={() => void handleChangePassword()}
          className="mt-4 cursor-pointer rounded-full bg-[var(--primary-color)] px-6 py-3 text-sm font-black text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
        >
          {isChangingPassword ? t("changePassword.submitting") : t("changePassword.submit")}
        </button>
      </div>
    </div>
  );
}

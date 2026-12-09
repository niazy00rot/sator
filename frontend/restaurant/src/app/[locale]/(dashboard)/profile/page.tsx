"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";

import { useRestaurant } from "@/lib/restaurant-context";
import {
  ApiError,
  changePassword,
  createRestaurant,
  deleteRestaurantCover,
  deleteRestaurantLogo,
  setRestaurantOpen,
  updateRestaurant,
  uploadRestaurantCover,
  uploadRestaurantLogo,
  validateImageFile,
  type UpdateRestaurantInput,
} from "@/lib/api";

type FormState = {
  name: string;
  description: string;
  phone: string;
  email: string;
  city: string;
  area: string;
  street: string;
  buildingNumber: string;
  logoUrl: string;
  coverImageUrl: string;
};

const emptyForm: FormState = {
  name: "",
  description: "",
  phone: "",
  email: "",
  city: "",
  area: "",
  street: "",
  buildingNumber: "",
  logoUrl: "",
  coverImageUrl: "",
};

export default function ProfilePage() {
  const t = useTranslations("profile");
  const tc = useTranslations("common");
  const { restaurant, isLoading, error: contextError, refreshRestaurants } = useRestaurant();

  const [form, setForm] = useState<FormState | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isTogglingOpen, setIsTogglingOpen] = useState(false);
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

  const formValue: FormState =
    form ??
    (restaurant
      ? {
          name: restaurant.name,
          description: restaurant.description ?? "",
          phone: restaurant.phone,
          email: restaurant.email ?? "",
          city: restaurant.city,
          area: restaurant.area,
          street: restaurant.street,
          buildingNumber: restaurant.building_number ?? "",
          logoUrl: restaurant.logo_url ?? "",
          coverImageUrl: restaurant.cover_image_url ?? "",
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
      if (restaurant) {
        const input: UpdateRestaurantInput = {
          name: formValue.name.trim() || undefined,
          description: formValue.description.trim() || null,
          phone: formValue.phone.trim() || undefined,
          email: formValue.email.trim() || null,
          city: formValue.city.trim() || undefined,
          area: formValue.area.trim() || undefined,
          street: formValue.street.trim() || undefined,
          building_number: formValue.buildingNumber.trim() || null,
          logo_url: formValue.logoUrl.trim() || null,
          cover_image_url: formValue.coverImageUrl.trim() || null,
        };
        await updateRestaurant(restaurant.id, input);
      } else {
        if (!formValue.name.trim() || !formValue.phone.trim() || !formValue.city.trim() || !formValue.area.trim() || !formValue.street.trim()) {
          setError(t("missingFields"));
          return;
        }
        await createRestaurant({
          name: formValue.name.trim(),
          phone: formValue.phone.trim(),
          city: formValue.city.trim(),
          area: formValue.area.trim(),
          street: formValue.street.trim(),
          description: formValue.description.trim() || undefined,
          email: formValue.email.trim() || undefined,
          building_number: formValue.buildingNumber.trim() || undefined,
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

  const handleToggleOpen = async () => {
    if (!restaurant) return;
    setIsTogglingOpen(true);
    setError("");
    setNotice("");
    try {
      await setRestaurantOpen(restaurant.id, !restaurant.is_open);
      await refreshRestaurants();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        setError(t("notApprovedWarning"));
      } else {
        setError(caught instanceof Error ? caught.message : tc("loadError"));
      }
    } finally {
      setIsTogglingOpen(false);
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

  const statusLabels: Record<string, string> = {
    pending: t("statuses.pending"),
    approved: t("statuses.approved"),
    rejected: t("statuses.rejected"),
    suspended: t("statuses.suspended"),
  };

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
        <div className="flex flex-wrap items-center gap-4 rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 dark:border-white/8">
          <div className="flex-1">
            <p className="text-sm font-bold text-[var(--foreground)]/60">{t("status")}</p>
            <p className="mt-1 text-lg font-black text-[var(--foreground)]">
              {statusLabels[restaurant.status] ?? restaurant.status}
              {" · "}
              {restaurant.is_open ? t("open") : t("closed")}
            </p>
            {restaurant.status !== "approved" && (
              <p className="mt-2 text-xs leading-6 text-amber-700 dark:text-amber-300">
                {t("notApprovedWarning")}
              </p>
            )}
            {restaurant.commission_rate != null && (
              <p className="mt-1 text-xs text-[var(--foreground)]/50">
                {t("commissionRate")}: {restaurant.commission_rate}%
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={isTogglingOpen}
            onClick={() => void handleToggleOpen()}
            className="cursor-pointer rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
          >
            {restaurant.is_open ? t("closed") : t("open")}
          </button>
        </div>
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
          {field(t("email"), "email", "", "email")}
          {field(t("city"), "city")}
          {field(t("area"), "area")}
          {field(t("street"), "street")}
          {field(t("buildingNumber"), "buildingNumber")}
          {field(t("logoUrl"), "logoUrl")}
          {field(t("coverImageUrl"), "coverImageUrl")}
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
          disabled={isSaving}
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

"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import {
  MdAdd,
  MdClose,
  MdDelete,
  MdEdit,
  MdImage,
  MdUpload,
} from "react-icons/md";

import { useRestaurant } from "@/lib/restaurant-context";
import {
  ApiError,
  createProduct,
  deleteProduct,
  deleteProductImage,
  getMenu,
  setProductAvailability,
  updateProduct,
  uploadProductImage,
  validateImageFile,
  type MenuCategory,
  type Product,
} from "@/lib/api";
import { formatPrice } from "@/lib/format";

type ProductFormState = {
  categoryId: string;
  name: string;
  description: string;
  price: string;
  isAvailable: boolean;
  imageFile: File | null;
  imagePreview: string | null;
};

const emptyProductForm = (categoryId: string): ProductFormState => ({
  categoryId,
  name: "",
  description: "",
  price: "",
  isAvailable: true,
  imageFile: null,
  imagePreview: null,
});

export default function MenuPage() {
  const t = useTranslations("menu");
  const tc = useTranslations("common");
  const { restaurant, isLoading: isLoadingRestaurants } = useRestaurant();

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [productForm, setProductForm] = useState<ProductFormState | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [uploadingProductId, setUploadingProductId] = useState<string | null>(null);
  const [imageError, setImageError] = useState("");
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    if (!restaurant) return;
    try {
      const menu = await getMenu(restaurant.id);
      setCategories(menu);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("loadError"));
    }
  }, [restaurant, t]);

  useEffect(() => {
    if (!restaurant) return;
    let active = true;

    const fetchMenu = async () => {
      setIsLoading(true);
      setError("");
      try {
        const menu = await getMenu(restaurant.id);
        if (active) setCategories(menu);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : t("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchMenu();
    return () => {
      active = false;
    };
  }, [restaurant, t]);

  const runMutation = async (fn: () => Promise<unknown>) => {
    setIsSaving(true);
    setError("");
    setNotice("");
    try {
      await fn();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tc("loadError"));
    } finally {
      setIsSaving(false);
    }
  };

  const closeProductForm = () => {
    if (productForm?.imagePreview) {
      URL.revokeObjectURL(productForm.imagePreview);
    }
    setProductForm(null);
    setEditingProduct(null);
  };

  const handleFormImageChange = (file: File | undefined) => {
    if (!file) return;
    const invalid = validateImageFile(file);
    if (invalid === "too_large") {
      setImageError(t("imageTooLarge"));
      return;
    }
    if (invalid === "invalid_type") {
      setImageError(t("imageInvalidType"));
      return;
    }
    setImageError("");
    if (productForm?.imagePreview) {
      URL.revokeObjectURL(productForm.imagePreview);
    }
    setProductForm((current) =>
      current ? { ...current, imageFile: file, imagePreview: URL.createObjectURL(file) } : current,
    );
  };

  const handleSaveProduct = () => {
    if (!restaurant || !productForm) return;
    const price = Number.parseFloat(productForm.price);
    if (!productForm.name.trim() || Number.isNaN(price) || price <= 0) {
      setFormError(t("invalidProduct"));
      return;
    }
    setFormError("");
    const imageFile = productForm.imageFile;

    void runMutation(async () => {
      let saved: Product;
      if (editingProduct) {
        saved = await updateProduct(editingProduct.id, {
          category_id: productForm.categoryId,
          name: productForm.name.trim(),
          description: productForm.description.trim() || null,
          price,
          is_available: productForm.isAvailable,
        });
      } else {
        saved = await createProduct(restaurant.id, {
          category_id: productForm.categoryId,
          name: productForm.name.trim(),
          description: productForm.description.trim() || null,
          price,
          is_available: productForm.isAvailable,
        });
      }
      if (imageFile) {
        try {
          await uploadProductImage(saved.id, imageFile);
          setNotice(t("imageUploaded"));
        } catch (caught) {
          if (caught instanceof ApiError && caught.status === 503) {
            setImageError(t("imageUploadNotConfigured"));
          } else {
            setImageError(caught instanceof Error ? caught.message : tc("loadError"));
          }
        }
      }
      closeProductForm();
    });
  };

  const handleDeleteProduct = (id: string) => {
    void runMutation(async () => {
      await deleteProduct(id);
      setDeletingProductId(null);
    });
  };

  const handleToggleAvailability = (product: Product) => {
    void runMutation(() => setProductAvailability(product.id, !product.is_available));
  };

  const handleImageUpload = async (product: Product, file: File | undefined) => {
    if (!file) return;
    const invalid = validateImageFile(file);
    if (invalid === "too_large") {
      setImageError(t("imageTooLarge"));
      return;
    }
    if (invalid === "invalid_type") {
      setImageError(t("imageInvalidType"));
      return;
    }
    setUploadingProductId(product.id);
    setImageError("");
    setNotice("");
    try {
      await uploadProductImage(product.id, file);
      setNotice(t("imageUploaded"));
      await load();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 503) {
        setImageError(t("imageUploadNotConfigured"));
      } else {
        setImageError(caught instanceof Error ? caught.message : tc("loadError"));
      }
    } finally {
      setUploadingProductId(null);
    }
  };

  const handleImageDelete = (product: Product) => {
    void runMutation(() => deleteProductImage(product.id));
  };

  const inputClassName =
    "w-full rounded-2xl border border-[var(--foreground)]/10 bg-[var(--background)] px-4 py-3 text-sm text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--foreground)]/35 focus:border-[var(--primary-color)]";

  if (isLoadingRestaurants || isLoading) {
    return <p className="text-sm font-bold text-[var(--foreground)]/60">{tc("loading")}</p>;
  }

  if (!restaurant) {
    return (
      <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
        <p className="text-sm text-[var(--foreground)]/60">{tc("noResults")}</p>
      </div>
    );
  }

  const dishes = categories.flatMap((category) => category.products ?? []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-[var(--foreground)] sm:text-3xl">{t("title")}</h1>
          <p className="mt-1 text-sm text-[var(--foreground)]/60">
            {restaurant.name} — {t("subtitle")}
          </p>
        </div>
        <button
          type="button"
          disabled={categories.length === 0}
          onClick={() => {
            setProductForm(emptyProductForm(categories[0].id));
            setEditingProduct(null);
            setFormError("");
          }}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[var(--primary-color)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <MdAdd size={18} />
          {t("addProduct")}
        </button>
      </div>

      {error && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{error}</p>
      )}
      {imageError && (
        <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">{imageError}</p>
      )}

      {categories.length === 0 ? (
        <div className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-8 text-center dark:border-white/8">
          <p className="text-sm text-[var(--foreground)]/60">{t("noCategories")}</p>
        </div>
      ) : (
        <section className="rounded-3xl border border-black/5 bg-[var(--surface-color)] p-5 sm:p-6 dark:border-white/8">
          <p className="text-xs font-bold text-[var(--foreground)]/40">
            {dishes.length} {t("products")}
          </p>

          <div className="mt-5 space-y-3">
            {dishes.length === 0 ? (
              <p className="text-sm text-[var(--foreground)]/60">{t("noProducts")}</p>
            ) : (
              dishes.map((product) => (
                    <article
                      key={product.id}
                      className="flex flex-wrap items-center gap-4 rounded-2xl border border-black/5 bg-[var(--background)] p-4 dark:border-white/8"
                    >
                      {product.image_url ? (
                        <Image
                          src={product.image_url}
                          alt={product.name}
                          width={64}
                          height={64}
                          unoptimized
                          className="size-16 shrink-0 rounded-2xl object-cover"
                        />
                      ) : (
                        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-[var(--surface-color)] text-[var(--foreground)]/40">
                          <MdImage size={26} />
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-black text-[var(--foreground)]">
                          {product.name}
                        </p>
                        {product.description && (
                          <p className="truncate text-xs text-[var(--foreground)]/50">
                            {product.description}
                          </p>
                        )}
                        <p className="mt-1 text-xs font-bold text-[var(--foreground)]/60">
                          {formatPrice(product.price, tc("currency"))}
                          {product.preparation_time_minutes > 0
                            ? ` · ${product.preparation_time_minutes} ${t("preparationTimeMinutes")}`
                            : ""}
                        </p>
                        <span
                          className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                            product.is_available
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-black/10 text-[var(--foreground)]/60"
                          }`}
                        >
                          {product.is_available ? t("available") : t("unavailable")}
                        </span>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--foreground)]/10 px-3 py-2 text-xs font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]">
                          <MdUpload size={16} />
                          {uploadingProductId === product.id ? t("uploadingImage") : t("uploadImage")}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={uploadingProductId === product.id}
                            onChange={(event) => {
                              void handleImageUpload(product, event.target.files?.[0]);
                              event.target.value = "";
                            }}
                          />
                        </label>
                        {product.image_url && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleImageDelete(product)}
                            className="cursor-pointer rounded-full border border-red-500/30 px-3 py-2 text-xs font-bold text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-60"
                          >
                            {t("removeImage")}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleToggleAvailability(product)}
                          className="cursor-pointer rounded-full border border-[var(--foreground)]/10 px-3 py-2 text-xs font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)] disabled:opacity-60"
                        >
                          {product.is_available ? t("unavailable") : t("available")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(product);
                            setFormError("");
                            setProductForm({
                              categoryId: product.category_id,
                              name: product.name,
                              description: product.description ?? "",
                              price: String(product.price),
                              isAvailable: product.is_available,
                              imageFile: null,
                              imagePreview: null,
                            });
                          }}
                          className="grid size-9 cursor-pointer place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]"
                          aria-label={t("editProduct")}
                        >
                          <MdEdit size={17} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingProductId(product.id)}
                          className="grid size-9 cursor-pointer place-items-center rounded-full border border-red-500/30 text-red-600 transition-colors hover:bg-red-500/10"
                          aria-label={t("deleteProduct")}
                        >
                          <MdDelete size={17} />
                        </button>
                      </div>

                      {deletingProductId === product.id && (
                        <div className="w-full rounded-2xl border border-red-500/30 bg-red-500/5 p-4">
                          <p className="text-sm font-bold text-[var(--foreground)]">
                            {t("confirmDeleteProduct")}
                          </p>
                          <div className="mt-3 flex gap-2">
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => handleDeleteProduct(product.id)}
                              className="cursor-pointer rounded-full bg-red-500 px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-red-600 disabled:opacity-60"
                            >
                              {tc("delete")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingProductId(null)}
                              className="cursor-pointer rounded-full border border-[var(--foreground)]/10 px-5 py-2 text-sm font-bold text-[var(--foreground)]"
                            >
                              {tc("cancel")}
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                ))
              )}
            </div>
          </section>
      )}

      {notice && (
        <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-600">{notice}</p>
      )}

      {productForm && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[var(--background)] p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-black text-[var(--foreground)]">
                {editingProduct ? t("editProduct") : t("addProduct")}
              </h2>
              <button
                type="button"
                onClick={closeProductForm}
                className="grid size-9 cursor-pointer place-items-center rounded-full border border-[var(--foreground)]/10 text-[var(--foreground)]"
                aria-label={tc("close")}
              >
                <MdClose size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
                  {t("productName")}
                </label>
                <input
                  type="text"
                  value={productForm.name}
                  onChange={(event) => setProductForm({ ...productForm, name: event.target.value })}
                  placeholder={t("productNamePlaceholder")}
                  className={inputClassName}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
                  {t("productDescription")}
                </label>
                <input
                  type="text"
                  value={productForm.description}
                  onChange={(event) => setProductForm({ ...productForm, description: event.target.value })}
                  placeholder={t("productDescriptionPlaceholder")}
                  className={inputClassName}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
                  {t("price")} ({tc("currency")})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={productForm.price}
                  onChange={(event) => setProductForm({ ...productForm, price: event.target.value })}
                  className={inputClassName}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-[var(--foreground)]">
                  {t("image")}
                </label>
                <div className="flex items-center gap-3">
                  {productForm.imagePreview || editingProduct?.image_url ? (
                    <Image
                      src={productForm.imagePreview ?? editingProduct?.image_url ?? ""}
                      alt={productForm.name}
                      width={64}
                      height={64}
                      unoptimized
                      className="size-16 shrink-0 rounded-2xl object-cover"
                    />
                  ) : (
                    <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-[var(--surface-color)] text-[var(--foreground)]/40">
                      <MdImage size={26} />
                    </span>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--foreground)]/10 px-3 py-2 text-xs font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]">
                    <MdUpload size={16} />
                    {t("uploadImage")}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) => {
                        handleFormImageChange(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <p className="mt-1.5 text-xs leading-6 text-[var(--foreground)]/50">{t("imageHint")}</p>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-[var(--foreground)]">
                <input
                  type="checkbox"
                  checked={productForm.isAvailable}
                  onChange={(event) => setProductForm({ ...productForm, isAvailable: event.target.checked })}
                  className="size-4 accent-[#E43C00]"
                />
                {t("available")}
              </label>

              {formError && (
                <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm font-bold text-red-600">
                  {formError}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isSaving || !productForm.name.trim() || !productForm.price}
                  onClick={handleSaveProduct}
                  className="flex-1 cursor-pointer rounded-full bg-[var(--primary-color)] py-3 text-sm font-black text-white transition-colors hover:bg-[var(--primary-hover)] disabled:opacity-60"
                >
                  {tc("save")}
                </button>
                <button
                  type="button"
                  onClick={closeProductForm}
                  className="flex-1 cursor-pointer rounded-full border border-[var(--foreground)]/10 py-3 text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-color)]"
                >
                  {tc("cancel")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

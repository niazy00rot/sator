import { Suspense } from "react";
import Image from "next/image";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MdRestaurant } from "react-icons/md";

import { Link } from "@/i18n/navigation";
import AddToCartButton from "@/components/cart/AddToCartButton";
import { getApiBaseUrl } from "@/lib/api";

type MenuProduct = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
};

type MenuCategory = {
  id: string;
  name: string;
  description: string | null;
  products?: MenuProduct[];
};

type Restaurant = {
  name: string;
};

type RestaurantMenuPageProps = {
  params: Promise<{ id: string; locale: string }>;
};

async function fetchRestaurant(id: string): Promise<Restaurant> {
  const response = await fetch(
    `${getApiBaseUrl()}/api/restaurants/${id}`,
  );
  if (!response.ok) {
    throw new Error(`Restaurant API returned HTTP ${response.status}`);
  }

  return response.json();
}

async function fetchRestaurantMenu(id: string): Promise<MenuCategory[]> {
  const response = await fetch(`${getApiBaseUrl()}/api/restaurants/${id}/menu`);

  return response.json();
}

export async function generateMetadata({
  params,
}: RestaurantMenuPageProps): Promise<Metadata> {
  const { id } = await params;

  try {
    const restaurant = await fetchRestaurant(id);
    return { title: `${restaurant.name} - menu` };
  } catch (error) {
    console.error("Failed to load restaurant title", error);
    return { title: "menu" };
  }
}

export default function RestaurantMenuPage({
  params,
}: RestaurantMenuPageProps) {
  return (
    <Suspense fallback={<MenuLoading />}>
      <RestaurantMenuContent params={params} />
    </Suspense>
  );
}

async function RestaurantMenuContent({
  params,
}: RestaurantMenuPageProps) {
  const { id, locale } = await params;
  const t = await getTranslations({ locale, namespace: "restaurants" });
  let restaurant: Restaurant | null = null;
  let categories: MenuCategory[] = [];
  let loadFailed = false;

  try {
    [restaurant, categories] = await Promise.all([
      fetchRestaurant(id),
      fetchRestaurantMenu(id),
    ]);
  } catch (error) {
    console.error("Failed to load restaurant menu", error);
    loadFailed = true;
  }

  const products = categories.flatMap((category) => category.products ?? []);
  const priceFormatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EGP",
  });

  return (
    <main className="min-h-[calc(100vh-72px)] bg-[var(--background)]">
      <header className="bg-[var(--surface-color)]/45">
        <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-12">
          <Link
            href="/restaurants"
            className="text-sm font-bold text-[var(--primary-color)] hover:underline"
          >
            {t("allRestaurants")}
          </Link>
          <h1 className="mt-4 text-4xl font-black text-[var(--foreground)]">
            {restaurant ? `${restaurant.name} - Menu` : t("menu")}
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14">
        {loadFailed ? (
          <p role="alert" className="rounded-2xl bg-red-500/5 p-5 text-sm text-red-600">
            {t("menuLoadError")}
          </p>
        ) : products.length === 0 ? (
          <p className="rounded-2xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 p-6 text-sm text-[var(--foreground)]/65">
            {t("noProducts")}
          </p>
        ) : (
          <div className="space-y-10">
            {categories.map((category) => {
              if (!category.products?.length) return null;

              return (
                <section key={category.id}>
                  <h2 className="mb-4 text-2xl font-black text-[var(--foreground)]">
                    {category.name}
                  </h2>
                  {category.description && (
                    <p className="mb-5 text-sm text-[var(--foreground)]/60">
                      {category.description}
                    </p>
                  )}
                  <div className="grid gap-4 md:grid-cols-2">
                    {category.products.map((product) => (
                      <article
                        key={product.id}
                        className="flex gap-4 overflow-hidden rounded-2xl border border-[var(--foreground)]/8 bg-[var(--background)] p-4 shadow-[0_8px_24px_rgba(36,32,28,.04)]"
                      >
                        <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-[var(--surface-color)]">
                          {product.image_url ? (
                            <Image
                              src={product.image_url}
                              alt={product.name}
                              fill
                              unoptimized
                              sizes="96px"
                              className="object-cover"
                            />
                          ) : (
                            <div className="grid size-full place-items-center text-[var(--primary-color)]">
                              <MdRestaurant size={28} aria-hidden="true" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3 className="font-black text-[var(--foreground)]">
                              {product.name}
                            </h3>
                            <p className="shrink-0 text-sm font-extrabold text-[var(--primary-color)]">
                              {priceFormatter.format(product.price)}
                            </p>
                          </div>
                          {product.description && (
                            <p className="mt-2 text-sm leading-6 text-[var(--foreground)]/60">
                              {product.description}
                            </p>
                          )}
                          <div className="mt-4">
                            <AddToCartButton productId={product.id} />
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

function MenuLoading() {
  return (
    <main
      aria-busy="true"
      className="min-h-[calc(100vh-72px)] bg-[var(--background)]"
    >
      <div className="bg-[var(--surface-color)]/45">
        <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-12">
          <div className="h-4 w-32 animate-pulse rounded bg-[var(--foreground)]/10" />
          <div className="mt-4 h-10 w-64 animate-pulse rounded bg-[var(--foreground)]/10" />
        </div>
      </div>
      <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14">
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="h-36 animate-pulse rounded-2xl bg-[var(--surface-color)]/50"
            />
          ))}
        </div>
      </div>
    </main>
  );
}

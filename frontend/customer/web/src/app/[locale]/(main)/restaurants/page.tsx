import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { MdFastfood, MdIcecream, MdLocalPizza, MdOutdoorGrill, MdRestaurant, MdSetMeal } from "react-icons/md";

import { Link } from "@/i18n/navigation";

const restaurantCategories = [
  { key: "burgers", categoryNames: ["burger"], Icon: MdFastfood },
  { key: "pizza", categoryNames: ["pizza"], Icon: MdLocalPizza },
  { key: "pasta", categoryNames: ["pasta"], Icon: MdRestaurant },
  { key: "grills", categoryNames: ["grills"], Icon: MdOutdoorGrill },
  { key: "seafood", categoryNames: ["seafood"], Icon: MdSetMeal },
  { key: "desserts", categoryNames: ["desserts"], Icon: MdIcecream },
] as const;

export const instant = false;

type Restaurant = {
  id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  is_open: boolean;
  city: string;
  area: string;
  categories?: { name: string }[];
};

type RestaurantListResponse = {
  items: Restaurant[];
  total: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRestaurant(value: unknown): value is Restaurant {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    (typeof value.description === "string" || value.description === null) &&
    (typeof value.logo_url === "string" || value.logo_url === null) &&
    (typeof value.cover_image_url === "string" ||
      value.cover_image_url === null) &&
    typeof value.is_open === "boolean" &&
    typeof value.city === "string" &&
    typeof value.area === "string" &&
    (value.categories === undefined ||
      (Array.isArray(value.categories) &&
        value.categories.every(
          (category) => isRecord(category) && typeof category.name === "string",
        )))
  );
}

function isRestaurantListResponse(
  value: unknown,
): value is RestaurantListResponse {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isRestaurant) &&
    typeof value.total === "number"
  );
}

async function fetchRestaurantPage(apiBaseUrl: string, page: number): Promise<RestaurantListResponse> {
  const url = new URL("/api/restaurants", apiBaseUrl);
  url.searchParams.set("page", String(page));
  url.searchParams.set("page_size", "100");

  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Restaurant API returned HTTP ${response.status}`);
  }

  const payload: unknown = await response.json();
  if (!isRestaurantListResponse(payload)) {
    throw new Error("Restaurant API returned an invalid response");
  }

  return payload;
}

async function fetchRestaurants(): Promise<Restaurant[]> {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!apiBaseUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured");
  }

  const firstPage = await fetchRestaurantPage(apiBaseUrl, 1);
  const restaurants = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / 100);

  for (let page = 2; page <= pageCount; page += 1) {
    const result = await fetchRestaurantPage(apiBaseUrl, page);
    restaurants.push(...result.items);
  }

  return restaurants;
}

function normalizeCategoryName(name: string): string {
  return name.trim().toLocaleLowerCase();
}

function belongsToCategory(
  restaurant: Restaurant,
  categoryKey: (typeof restaurantCategories)[number]["key"],
): boolean {
  const category = restaurantCategories.find(({ key }) => key === categoryKey);
  if (!category) return false;

  return (
    restaurant.categories?.some(({ name }) =>
      category.categoryNames.some(
        (categoryName) => normalizeCategoryName(name) === categoryName,
      ),
    ) ?? false
  );
}

type RestaurantsPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category?: string | string[] }>;
};

export default async function RestaurantsPage({
  params,
  searchParams,
}: RestaurantsPageProps) {
  const [{ locale }, query] = await Promise.all([params, searchParams]);
  const t = await getTranslations({ locale, namespace: "restaurants" });
  const tHome = await getTranslations({ locale, namespace: "landing.home" });
  const rawCategory = Array.isArray(query.category)
    ? query.category[0]
    : query.category;
  const selectedCategory = restaurantCategories.find(
    ({ key }) => key === rawCategory,
  );

  let restaurants: Restaurant[] = [];
  let loadFailed = false;
  try {
    restaurants = await fetchRestaurants();
  } catch (error) {
    console.error("Failed to load restaurants", error);
    loadFailed = true;
  }

  const visibleRestaurants = selectedCategory
    ? restaurants.filter((restaurant) =>
        belongsToCategory(restaurant, selectedCategory.key),
      )
    : restaurants;

  return (
    <main className="min-h-[calc(100vh-72px)] bg-[var(--background)]">
      <section className="bg-[var(--surface-color)]/45">
        <div className="mx-auto max-w-[1180px] px-5 py-12 sm:px-8 sm:py-16">
          <p className="mb-3 text-sm font-black text-[var(--primary-color)]">
            {t("eyebrow")}
          </p>
          <h1 className="text-4xl font-black tracking-tight text-[var(--foreground)] sm:text-5xl">
            {t("title")}
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--foreground)]/60 sm:text-base">
            {t("description")}
          </p>

          <div className="mt-9 flex gap-3 overflow-x-auto pb-2">
            <Link
              href="/restaurants"
              className={`shrink-0 rounded-full border px-5 py-3 text-sm font-extrabold transition ${
                !selectedCategory
                  ? "border-[var(--primary-color)] bg-[var(--primary-color)] text-white"
                  : "border-[var(--foreground)]/10 bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--primary-color)]/40"
              }`}
            >
              {t("allCategories")}
            </Link>
            {restaurantCategories.map(({ key, Icon }) => (
              <Link
                key={key}
                href={`/restaurants?category=${key}`}
                aria-current={selectedCategory?.key === key ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-full border px-5 py-3 text-sm font-extrabold transition ${
                  selectedCategory?.key === key
                    ? "border-[var(--primary-color)] bg-[var(--primary-color)] text-white"
                    : "border-[var(--foreground)]/10 bg-[var(--background)] text-[var(--foreground)] hover:border-[var(--primary-color)]/40"
                }`}
              >
                <Icon size={18} aria-hidden="true" />
                {tHome(`categoryNames.${key}`)}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-black text-[var(--foreground)]">
            {selectedCategory
              ? tHome(`categoryNames.${selectedCategory.key}`)
              : t("allRestaurants")}
          </h2>
          {!loadFailed && (
            <p className="text-sm font-bold text-[var(--foreground)]/55">
              {t("restaurantCount", { count: visibleRestaurants.length })}
            </p>
          )}
        </div>

        {loadFailed ? (
          <p role="alert" className="rounded-2xl bg-red-500/5 p-5 text-sm text-red-600">
            {t("loadError")}
          </p>
        ) : visibleRestaurants.length === 0 ? (
          <p className="rounded-2xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 p-6 text-sm text-[var(--foreground)]/65">
            {t("noRestaurants")}
          </p>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {visibleRestaurants.map((restaurant) => (
              <article
                key={restaurant.id}
                className="overflow-hidden rounded-3xl border border-[var(--foreground)]/8 bg-[var(--background)] shadow-[0_12px_35px_rgba(36,32,28,.06)]"
              >
                <div className="relative h-48 bg-[var(--surface-color)] sm:h-56">
                  {restaurant.cover_image_url ? (
                    <Image
                      src={restaurant.cover_image_url}
                      alt=""
                      fill
                      unoptimized
                      sizes="(max-width: 768px) 100vw, 50vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-[var(--primary-color)]/20 via-[var(--surface-color)] to-[var(--primary-color)]/5" />
                  )}
                  <span className="absolute end-4 top-4 rounded-full bg-[var(--background)]/90 px-3 py-1.5 text-xs font-extrabold text-[var(--foreground)] backdrop-blur">
                    {restaurant.is_open ? t("open") : t("closed")}
                  </span>
                </div>

                <div className="flex items-start gap-4 p-5 sm:p-6">
                  <div className="relative -mt-12 grid size-[76px] shrink-0 place-items-center overflow-hidden rounded-2xl border-4 border-[var(--background)] bg-[var(--surface-color)] text-[var(--primary-color)] shadow-md">
                    {restaurant.logo_url ? (
                      <Image
                        src={restaurant.logo_url}
                        alt=""
                        fill
                        unoptimized
                        sizes="76px"
                        className="object-cover"
                      />
                    ) : (
                      <MdRestaurant size={32} aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 pt-1">
                    <h3 className="truncate text-lg font-black text-[var(--foreground)]">
                      {restaurant.name}
                    </h3>
                    <p className="mt-1 text-xs font-bold text-[var(--foreground)]/50">
                      {[restaurant.area, restaurant.city].filter(Boolean).join("، ")}
                    </p>
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-[var(--foreground)]/65">
                      {restaurant.description || t("noDescription")}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
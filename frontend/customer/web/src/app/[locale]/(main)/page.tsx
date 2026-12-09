"use client";

import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import {
  MdFastfood,
  MdIcecream,
  MdLocalPizza,
  MdLocationOn,
  MdOutdoorGrill,
  MdRestaurant,
  MdSearch,
  MdSchedule,
  MdSetMeal,
} from "react-icons/md";

import HomeLoading from "@/components/shared/HomeLoading";
import { Link } from "@/i18n/navigation";

const restaurantCategories = [
  { key: "burgers", Icon: MdFastfood },
  { key: "pizza", Icon: MdLocalPizza },
  { key: "paste", Icon: MdRestaurant },
  { key: "grills", Icon: MdOutdoorGrill },
  { key: "seafood", Icon: MdSetMeal },
  { key: "desserts", Icon: MdIcecream },
] as const;

export default function Home() {
  const locale = useLocale();
  const t = useTranslations("landing.home");

  return (
    <>
      <HomeLoading />
      <main className="overflow-hidden">
        <section className="relative">
          <div className="pointer-events-none absolute -start-32 top-16 size-72 rounded-full bg-[var(--primary-color)]/5 blur-3xl" />
          <div className="mx-auto grid min-h-[600px] max-w-[1180px] items-center gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:py-20">
            <div className="relative z-10">
              <h1 className="max-w-[650px] text-[44px] font-black leading-[1.08] tracking-tight text-[var(--foreground)] sm:text-[58px] lg:text-[68px]">
                {t("title")}{" "}
                <span className="text-[var(--primary-color)]">{t("titleAccent")}</span>
              </h1>
              <p className="mt-6 max-w-[560px] text-base leading-8 text-[var(--foreground)]/60 sm:text-lg">
                {t("description")}
              </p>

              <div className="mt-8 flex max-w-[650px] flex-col gap-2 rounded-[22px] border border-[var(--foreground)]/8 bg-[var(--background)] p-2 shadow-[0_18px_50px_rgba(36,32,28,.08)] sm:flex-row">
                <label className="flex h-12 min-w-0 flex-1 items-center gap-3 px-3">
                  <MdLocationOn size={21} className="shrink-0 text-[var(--primary-color)]" />
                  <input
                    aria-label={t("locationLabel")}
                    placeholder={t("locationPlaceholder")}
                    className="min-w-0 flex-1 bg-transparent text-sm font-bold outline-none placeholder:font-medium placeholder:text-[var(--foreground)]/35"
                  />
                </label>
                <Link
                  href="/restaurants"
                  className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--primary-color)] px-5 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-[var(--primary-hover)]"
                >
                  <MdSearch size={20} />
                  {t("findFood")}
                </Link>
              </div>

              <div className="mt-7 flex flex-wrap gap-x-7 gap-y-3 text-sm text-[var(--foreground)]/60">
                <span className="flex items-center gap-2">
                  <MdSchedule size={18} className="text-[var(--primary-color)]" />
                  {t("fastDelivery")}
                </span>
                <span className="flex items-center gap-2">
                  <MdRestaurant size={18} className="text-[var(--primary-color)]" />
                  {t("topRestaurants")}
                </span>
              </div>
            </div>

            <div className="relative mx-auto hidden aspect-square w-full max-w-[610px] items-center justify-center lg:flex">
              <div className="absolute inset-[8%] rounded-full bg-[var(--surface-color)]/55" />
              <Image
                src="/landing.png"
                alt="Delicious food"
                width={1100}
                height={1100}
                priority
                className={`relative z-10 h-full w-full object-contain drop-shadow-[0_24px_28px_rgba(36,32,28,.12)] ${
                  locale === "ar" ? "-scale-x-100" : ""
                }`}
              />
            </div>
          </div>
        </section>

        <section className="bg-[var(--surface-color)]/45">
          <div className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20">
            <div className="mb-9 max-w-xl">
              <p className="mb-3 text-sm font-black text-[var(--primary-color)]">
                {t("categoriesEyebrow")}
              </p>
              <h2 className="text-3xl font-black tracking-tight text-[var(--foreground)] sm:text-4xl">
                {t("categoriesTitle")}
              </h2>
              <p className="mt-3 text-sm leading-7 text-[var(--foreground)]/60 sm:text-base">
                {t("categoriesDescription")}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
              {restaurantCategories.map(({ key, Icon }) => (
                <Link
                  key={key}
                  href={`/restaurants?category=${key}`}
                  className="group flex min-h-36 flex-col items-center justify-center gap-3 rounded-3xl border border-[var(--foreground)]/6 bg-[var(--background)] px-4 py-6 text-center shadow-[0_8px_24px_rgba(36,32,28,.04)] transition hover:-translate-y-1 hover:border-[var(--primary-color)]/25 hover:shadow-[0_16px_32px_rgba(36,32,28,.09)]"
                >
                  <span className="grid size-14 place-items-center rounded-2xl bg-[var(--primary-color)]/10 text-[var(--primary-color)] transition group-hover:bg-[var(--primary-color)] group-hover:text-white">
                    <Icon size={28} aria-hidden="true" />
                  </span>
                  <span className="text-sm font-extrabold text-[var(--foreground)]">
                    {t(`categoryNames.${key}`)}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
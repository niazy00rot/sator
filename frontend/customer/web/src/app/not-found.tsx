import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { Cairo, Geist, Geist_Mono } from "next/font/google";

import "./[locale]/globals.css";

/**
 * The branded 404 page for the customer web app.
 *
 * It lives at the app root (not under [locale]) because only the root
 * not-found file is used for unmatched URLs in this setup. It therefore
 * renders outside the [locale] layout, so it brings its own copy of the
 * brand: the global stylesheet, the fonts, and the logo.
 *
 * It is dynamic on purpose: the locale is resolved per request (from the
 * next-intl locale cookie, falling back to the requested path) so the
 * Arabic and English versions both render correctly.
 *
 * Theme: the page also renders outside the ThemeProvider, so it cannot
 * read the site's theme from context. Instead a small blocking script
 * (first child of <main>, runs before the rest paints) resolves the theme
 * exactly the way next-themes does — the saved "theme" value in
 * localStorage ("dark" / "light" / "system", falling back to the OS
 * preference) — and toggles the "dark" class on <html>. The brand
 * variables in globals.css already flip under .dark, so the 404 follows
 * the site's light/dark mode with no flash.
 */
export const dynamic = "force-dynamic";

// Same theme resolution as the site's ThemeProvider (next-themes,
// attribute="class", defaultTheme="system", storage key "theme").
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");var d=t==="dark"||(!t||t==="system")&&window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}})();`;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const cairo = Cairo({
  variable: "--font-arabic",
  subsets: ["arabic", "latin"],
});

type Locale = "ar" | "en";

const COPY: Record<
  Locale,
  {
    title: string;
    description: string;
    home: string;
    restaurants: string;
    metaTitle: string;
  }
> = {
  en: {
    title: "Page not found",
    description:
      "The page you are looking for does not exist or was moved. Let's get you back to something delicious.",
    home: "Back to home",
    restaurants: "Browse restaurants",
    metaTitle: "Page not found | Sator",
  },
  ar: {
    title: "الصفحة غير موجودة",
    description:
      "الصفحة اللي بتدور عليها مش موجودة أو اتنقلت. خلينا نرجعك لحاجة حلوة.",
    home: "رجوع للرئيسية",
    restaurants: "تصفح المطاعم",
    metaTitle: "الصفحة غير موجودة | Sator",
  },
};

async function getLocale(): Promise<Locale> {
  const cookieLocale = (await cookies()).get("NEXT_LOCALE")?.value;
  if (cookieLocale === "ar" || cookieLocale === "en") return cookieLocale;
  const path = (await headers()).get("x-invoke-path") ?? "";
  return path === "/ar" || path.startsWith("/ar/") ? "ar" : "en";
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: COPY[locale].metaTitle,
    description: COPY[locale].description,
  };
}

export default async function NotFound() {
  const locale = await getLocale();
  const t = COPY[locale];
  const prefix = locale === "ar" ? "/ar" : "/en";

  return (
    <main
      dir={locale === "ar" ? "rtl" : "ltr"}
      style={{
        fontFamily:
          locale === "ar"
            ? "var(--font-arabic)"
            : "var(--font-geist-sans)",
      }}
      className={`relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[var(--background)] px-5 py-16 text-center ${geistSans.variable} ${geistMono.variable} ${cairo.variable}`}
    >
      <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -start-32 top-16 size-72 rounded-full bg-[var(--primary-color)]/5 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -end-24 bottom-10 size-64 rounded-full bg-[var(--primary-color)]/10 blur-3xl"
      />

      <Link href={prefix} aria-label="Sator home" className="relative mb-10">
        <Image src="/logo.png" alt="Sator" width={150} height={46} priority />
      </Link>

      <p
        aria-hidden="true"
        className="relative text-[120px] font-black leading-none tracking-tight text-[var(--primary-color)] sm:text-[160px]"
      >
        404
      </p>

      <h1 className="relative mt-2 text-2xl font-black text-[var(--foreground)] sm:text-3xl">
        {t.title}
      </h1>
      <p className="relative mt-3 max-w-md text-base leading-relaxed text-[var(--foreground)]/65">
        {t.description}
      </p>

      <div className="relative mt-8 flex flex-col items-center gap-3 sm:flex-row">
        <Link
          href={prefix}
          className="flex h-12 items-center justify-center rounded-2xl bg-[var(--primary-color)] px-6 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-[var(--primary-hover)]"
        >
          {t.home}
        </Link>
        <Link
          href={`${prefix}/restaurants`}
          className="flex h-12 items-center justify-center rounded-2xl border border-[var(--foreground)]/10 bg-[var(--surface-color)] px-6 text-sm font-black text-[var(--foreground)] transition hover:-translate-y-0.5"
        >
          {t.restaurants}
        </Link>
      </div>
    </main>
  );
}

"use client";

import { useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { MdClose, MdPhoneAndroid } from "react-icons/md";
import { usePathname } from "@/i18n/navigation";

const mobileScreenQuery = "(max-width: 767px)";

function subscribeToMobileScreen(onChange: () => void) {
  const mediaQuery = window.matchMedia(mobileScreenQuery);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function getIsSmallScreen() {
  return window.matchMedia(mobileScreenQuery).matches;
}

export default function MobileAppPrompt() {
  const pathname = usePathname();
  const isSmallScreen = useSyncExternalStore(
    subscribeToMobileScreen,
    getIsSmallScreen,
    () => false,
  );
  const [isDismissed, setIsDismissed] = useState(false);
  const t = useTranslations("landing");

  if (
    pathname === "/app" ||
    pathname === "/delivery-app" ||
    !isSmallScreen ||
    isDismissed
  ) {
    return null;
  }

  return (
    <aside
      aria-labelledby="mobile-app-prompt-title"
      className="fixed inset-x-4 bottom-4 z-[60] md:hidden"
    >
      <div className="relative rounded-2xl border border-[var(--surface-color)] bg-[var(--background)] p-4 pe-12 text-[var(--foreground)] shadow-2xl">
        <button
          type="button"
          aria-label="close"
          onClick={() => setIsDismissed(true)}
          className="absolute end-2 top-2 grid size-8 place-items-center rounded-full text-[var(--foreground)]/60 transition-colors hover:bg-[var(--surface-color)] hover:text-[var(--foreground)]"
        >
          <MdClose size={20} aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--primary-color)]/10 text-[var(--primary-color)]">
            <MdPhoneAndroid size={25} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2
              id="mobile-app-prompt-title"
              className="text-sm font-extrabold"
            >
              {t("appPrompt.title")}
            </h2>
            <p className="mt-1 text-xs leading-5 text-[var(--foreground)]/65">
              {t("appPrompt.description")}
            </p>
            <a
              href="https://satorgo.vercel.app/app"
              className="mt-3 inline-flex min-h-9 items-center justify-center rounded-full bg-[var(--primary-color)] px-4 text-xs font-bold text-white transition-colors hover:bg-[var(--primary-hover)]"
            >
              {t("appPrompt.download")}
            </a>
          </div>
        </div>
      </div>
    </aside>
  );
}

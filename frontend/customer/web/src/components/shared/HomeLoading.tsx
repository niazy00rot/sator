
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

const MINIMUM_LOADING_MS = 2_500;

export default function HomeLoading() {
  const [isVisible, setIsVisible] = useState(true);
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsFadingOut(true);
    }, MINIMUM_LOADING_MS);

    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-label="Loading home page"
      onTransitionEnd={() => {
        if (isFadingOut) {
          setIsVisible(false);
        }
      }}
      className={`fixed inset-0 z-[9999] grid min-h-[100dvh] place-items-center bg-[var(--background)] transition-opacity duration-500 ease-in-out ${
        isFadingOut ? "opacity-0" : "opacity-100"
      } ${!isVisible ? "pointer-events-none invisible" : ""}`}
    >
      <Image
        src="/loading/loading.webp"
        alt=""
        width={800}
        height={270}
        unoptimized
        priority
        className="h-auto w-[65vw] max-w-[450px]"
      />
    </div>
  );
}

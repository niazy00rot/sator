import Image from "next/image";
import { useTranslations } from "next-intl";
import { MdDownload } from "react-icons/md";

type ApplicationDownloadProps = {
  application: "customer" | "delivery";
};

const applicationAssets = {
  customer: {
    downloadUrl: "/applications/Sator.apk",
    fileName: "Sator.apk",
    qrCodeUrl: "/applications/qrcode/sator.png",
  },
  delivery: {
    downloadUrl: "/applications/Sator%20Delivery.apk",
    fileName: "Sator Delivery.apk",
    qrCodeUrl: "/applications/qrcode/delivery-app.png",
  },
} as const;

export default function ApplicationDownload({
  application,
}: ApplicationDownloadProps) {
  const t = useTranslations("landing.appDownloads");
  const assets = applicationAssets[application];

  return (
    <main className="relative isolate overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 start-1/2 size-80 -translate-x-1/2 rounded-full bg-[var(--primary-color)]/8 blur-3xl"
      />
      <section className="relative mx-auto flex min-h-[65vh] max-w-[1180px] flex-col items-center justify-center px-5 py-16 text-center sm:px-8 sm:py-20">
        <p className="mb-3 text-sm font-black text-[var(--primary-color)]">
          {t(`${application}.eyebrow`)}
        </p>
        <h1 className="max-w-2xl text-3xl font-black tracking-tight text-[var(--foreground)] sm:text-5xl">
          {t(`${application}.title`)}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--foreground)]/65 sm:text-base">
          {t(`${application}.description`)}
        </p>

        <div className="mt-10 flex w-full max-w-[620px] flex-col items-center gap-6 rounded-[28px] border border-[var(--foreground)]/8 bg-[var(--background)] p-5 shadow-[0_18px_50px_rgba(36,32,28,.08)] sm:flex-row sm:justify-between sm:p-8">
          <a
            href={assets.downloadUrl}
            download={assets.fileName}
            className="inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-[var(--primary-color)] px-6 text-base font-black text-white transition hover:-translate-y-0.5 hover:bg-[var(--primary-hover)] sm:w-auto"
          >
            <MdDownload size={23} aria-hidden="true" />
            {t("download")}
          </a>

          <div className="flex flex-col items-center gap-3">
            <div className="shadow-sm">
              <Image
                src={assets.qrCodeUrl}
                alt={t("qrAlt", { app: t(`${application}.appName`) })}
                width={200}
                height={200}
                className="size-40 sm:size-48 rounded-2xl"
              />
            </div>
            <p className="text-sm font-bold text-[var(--foreground)]/65">
              {t("scanQr")}
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

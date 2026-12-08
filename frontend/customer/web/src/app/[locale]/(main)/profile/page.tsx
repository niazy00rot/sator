"use client";

import { FormEvent, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  MdAccountCircle,
  MdAdminPanelSettings,
  MdEmail,
  MdEdit,
  MdLogout,
  MdPhone,
  MdSave,
  MdClose,
} from "react-icons/md";

import { Link, useRouter } from "@/i18n/navigation";

type Profile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
};

function isProfileResponse(payload: unknown): payload is { data: Profile } {
  if (!payload || typeof payload !== "object" || !("data" in payload)) {
    return false;
  }

  const data = payload.data;
  return (
    !!data &&
    typeof data === "object" &&
    "id" in data &&
    typeof data.id === "string" &&
    "name" in data &&
    typeof data.name === "string" &&
    "email" in data &&
    typeof data.email === "string" &&
    "phone" in data &&
    typeof data.phone === "string" &&
    "role" in data &&
    typeof data.role === "string"
  );
}

export default function ProfilePage() {
  const t = useTranslations("profilePage");
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSavingName, setIsSavingName] = useState(false);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [error, setError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [nameDraft, setNameDraft] = useState("");
  const [nameError, setNameError] = useState("");
  const [nameSuccess, setNameSuccess] = useState("");

  const handleEditName = () => {
    if (!profile) return;
    setNameDraft(profile.name);
    setNameError("");
    setNameSuccess("");
    setIsEditingName(true);
  };

  const handleSaveName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = nameDraft.trim();
    if (name.length < 3 || name.length > 150) {
      setNameError(t("invalidName"));
      return;
    }

    setNameError("");
    setNameSuccess("");
    setIsSavingName(true);
    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
      if (!apiBaseUrl) {
        throw new Error("Profile service is not configured");
      }

      const response = await fetch(`${apiBaseUrl}/api/auth/me`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name }),
      });
      if (!response.ok) {
        throw new Error(`Name update failed (HTTP ${response.status})`);
      }

      const payload: unknown = await response.json();
      if (!isProfileResponse(payload)) {
        throw new Error("Profile update response has an invalid format");
      }

      setProfile(payload.data);
      setIsEditingName(false);
      setNameSuccess(t("nameUpdated"));
    } catch (caughtError) {
      console.error("Failed to update profile name:", caughtError);
      setNameError(t("updateNameError"));
    } finally {
      setIsSavingName(false);
    }
  };

  const handleLogout = async () => {
    setLogoutError("");
    setIsLoggingOut(true);

    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
      if (!apiBaseUrl) {
        throw new Error("Authentication service is not configured");
      }

      const response = await fetch(`${apiBaseUrl}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error(`Logout failed (HTTP ${response.status})`);
      }

      setIsUnauthenticated(true);
      setProfile(null);
      window.dispatchEvent(new Event("sator:auth-changed"));
      router.replace("/login");
    } catch (caughtError) {
      console.error("Failed to log out:", caughtError);
      setLogoutError(t("logoutError"));
    } finally {
      setIsLoggingOut(false);
    }
  };

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/api/auth/me`,
          { credentials: "include" },
        );

        if (response.status === 401) {
          if (active) setIsUnauthenticated(true);
          return;
        }
        if (!response.ok) {
          throw new Error(`Profile request failed (HTTP ${response.status})`);
        }

        const payload: unknown = await response.json();
        if (!isProfileResponse(payload)) {
          throw new Error("Profile response has an invalid format");
        }
        if (active) setProfile(payload.data);
      } catch (caughtError) {
        console.error("Failed to load profile:", caughtError);
        if (active) setError(t("loadError"));
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [t]);

  return (
    <main className="min-h-[calc(100vh-72px)] bg-[var(--background)]">
      <header className="bg-[var(--surface-color)]/45">
        <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-12">
          <h1 className="text-4xl font-black text-[var(--foreground)]">
            {t("title")}
          </h1>
          <p className="mt-3 text-sm text-[var(--foreground)]/60">
            {t("description")}
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-14">
        {isLoading ? (
          <p className="text-sm text-[var(--foreground)]/60" role="status">
            {t("loading")}
          </p>
        ) : isUnauthenticated ? (
          <section className="max-w-xl rounded-3xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 p-7">
            <p className="text-[var(--foreground)]/70">{t("loginRequired")}</p>
            <Link
              href="/login"
              className="mt-5 inline-flex h-11 items-center rounded-full bg-[var(--primary-color)] px-5 text-sm font-bold text-white"
            >
              {t("login")}
            </Link>
          </section>
        ) : error ? (
          <p
            role="alert"
            className="max-w-xl rounded-2xl bg-red-500/5 p-5 text-sm text-red-600"
          >
            {error}
          </p>
        ) : profile ? (
          <section className="max-w-2xl overflow-hidden rounded-3xl border border-[var(--foreground)]/8 bg-[var(--surface-color)]/35 shadow-[0_12px_35px_rgba(36,32,28,.06)]">
            <div className="flex items-center gap-4 border-b border-[var(--foreground)]/8 p-6 sm:p-8">
              <MdAccountCircle
                size={56}
                className="shrink-0 text-[var(--primary-color)]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                {!isEditingName ? (
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-2xl font-black text-[var(--foreground)]">
                      {profile.name}
                    </h2>
                    <button
                      type="button"
                      onClick={handleEditName}
                      aria-label={t("editName")}
                      title={t("editName")}
                      className="grid size-9 shrink-0 place-items-center rounded-full text-[var(--foreground)]/55 transition hover:bg-[var(--surface-color)] hover:text-[var(--primary-color)]"
                    >
                      <MdEdit size={19} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveName} className="space-y-2">
                    <label className="sr-only" htmlFor="profile-name">
                      {t("name")}
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      value={nameDraft}
                      onChange={(event) => setNameDraft(event.target.value)}
                      minLength={3}
                      maxLength={150}
                      autoComplete="name"
                      autoFocus
                      disabled={isSavingName}
                      className="h-11 w-full rounded-xl border border-[var(--foreground)]/15 bg-[var(--background)] px-3 text-base font-bold text-[var(--foreground)] outline-none focus:border-[var(--primary-color)]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={isSavingName}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--primary-color)] px-4 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <MdSave size={16} aria-hidden="true" />
                        {isSavingName ? t("savingName") : t("saveName")}
                      </button>
                      <button
                        type="button"
                        disabled={isSavingName}
                        onClick={() => {
                          setIsEditingName(false);
                          setNameError("");
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--foreground)]/10 px-4 text-xs font-bold text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <MdClose size={16} aria-hidden="true" />
                        {t("cancel")}
                      </button>
                    </div>
                    {nameError && (
                      <p role="alert" className="text-sm text-red-600">
                        {nameError}
                      </p>
                    )}
                  </form>
                )}
                <p className="mt-1 truncate text-sm text-[var(--foreground)]/60">
                  {profile.email}
                </p>
              </div>
            </div>

            <dl className="divide-y divide-[var(--foreground)]/8 px-6 sm:px-8">
              <div className="flex items-center gap-4 py-5">
                <MdEmail
                  size={21}
                  className="shrink-0 text-[var(--primary-color)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-[var(--foreground)]/50">
                    {t("email")}
                  </dt>
                  <dd className="mt-1 break-all text-sm font-semibold text-[var(--foreground)]">
                    {profile.email || t("notProvided")}
                  </dd>
                </div>
              </div>
              <div className="flex items-center gap-4 py-5">
                <MdPhone
                  size={21}
                  className="shrink-0 text-[var(--primary-color)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-[var(--foreground)]/50">
                    {t("phone")}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[var(--foreground)]">
                    {profile.phone || t("notProvided")}
                  </dd>
                </div>
              </div>
              <div className="flex items-center gap-4 py-5">
                <MdAdminPanelSettings
                  size={21}
                  className="shrink-0 text-[var(--primary-color)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-[var(--foreground)]/50">
                    {t("role")}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold capitalize text-[var(--foreground)]">
                    {profile.role}
                  </dd>
                </div>
              </div>
            </dl>
            {nameSuccess && (
              <p role="status" className="px-6 pt-4 text-sm text-green-600 sm:px-8">
                {nameSuccess}
              </p>
            )}
            <div className="border-t border-[var(--foreground)]/8 p-6 sm:px-8">
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-red-500/20 px-5 text-sm font-bold cursor-pointer text-red-600 transition hover:bg-red-500/5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <MdLogout size={19} aria-hidden="true" />
                {isLoggingOut ? t("loggingOut") : t("logout")}
              </button>
              {logoutError && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                  {logoutError}
                </p>
              )}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}

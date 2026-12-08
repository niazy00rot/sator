"use client";

import { createContext, useContext } from "react";

import { ApiError, type UserProfile } from "@/lib/api";

type AdminContextValue = {
  user: UserProfile;
};

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ user, children }: { user: UserProfile; children: React.ReactNode }) {
  return <AdminContext.Provider value={{ user }}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error("useAdmin must be used inside AdminProvider");
  }
  return ctx;
}

export function isUnauthorized(caught: unknown): boolean {
  return caught instanceof ApiError && caught.status === 401;
}

export function isForbidden(caught: unknown): boolean {
  return caught instanceof ApiError && caught.status === 403;
}

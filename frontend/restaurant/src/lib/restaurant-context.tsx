"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { ApiError, listMyRestaurants, type Restaurant, type UserProfile } from "@/lib/api";

type RestaurantContextValue = {
  user: UserProfile | null;
  restaurants: Restaurant[];
  selected: Restaurant | null;
  selectRestaurant: (id: string) => void;
  refreshRestaurants: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
};

const RestaurantContext = createContext<RestaurantContextValue | null>(null);

const SELECTED_KEY = "sator:selected-restaurant-id";

export function RestaurantProvider({
  user,
  children,
}: {
  user: UserProfile;
  children: React.ReactNode;
}) {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const page = await listMyRestaurants(1, 100);
      setRestaurants(page.items);
      setSelectedId((current) => {
        if (current && page.items.some((r) => r.id === current)) {
          return current;
        }
        const stored =
          typeof window !== "undefined" ? window.localStorage.getItem(SELECTED_KEY) : null;
        if (stored && page.items.some((r) => r.id === stored)) {
          return stored;
        }
        return page.items[0]?.id ?? null;
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load restaurants");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    const fetchRestaurants = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const page = await listMyRestaurants(1, 100);
        if (!active) return;
        setRestaurants(page.items);
        setSelectedId((current) => {
          if (current && page.items.some((r) => r.id === current)) {
            return current;
          }
          const stored =
            typeof window !== "undefined" ? window.localStorage.getItem(SELECTED_KEY) : null;
          if (stored && page.items.some((r) => r.id === stored)) {
            return stored;
          }
          return page.items[0]?.id ?? null;
        });
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Failed to load restaurants");
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetchRestaurants();
    return () => {
      active = false;
    };
  }, []);

  const selectRestaurant = useCallback((id: string) => {
    setSelectedId(id);
    window.localStorage.setItem(SELECTED_KEY, id);
  }, []);

  const value = useMemo<RestaurantContextValue>(() => {
    return {
      user,
      restaurants,
      selected: restaurants.find((r) => r.id === selectedId) ?? null,
      selectRestaurant,
      refreshRestaurants: load,
      isLoading,
      error,
    };
  }, [user, restaurants, selectedId, selectRestaurant, load, isLoading, error]);

  return <RestaurantContext.Provider value={value}>{children}</RestaurantContext.Provider>;
}

export function useRestaurant(): RestaurantContextValue {
  const ctx = useContext(RestaurantContext);
  if (!ctx) {
    throw new Error("useRestaurant must be used inside RestaurantProvider");
  }
  return ctx;
}

export function isUnauthorized(caught: unknown): boolean {
  return caught instanceof ApiError && caught.status === 401;
}

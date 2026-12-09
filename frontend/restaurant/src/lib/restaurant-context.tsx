"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { listMyRestaurants, type Restaurant, type UserProfile } from "@/lib/api";

type RestaurantContextValue = {
  user: UserProfile | null;
  restaurant: Restaurant | null;
  refreshRestaurants: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
};

const RestaurantContext = createContext<RestaurantContextValue | null>(null);

export function RestaurantProvider({
  user,
  children,
}: {
  user: UserProfile;
  children: React.ReactNode;
}) {
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRestaurant = useCallback(async () => {
    const page = await listMyRestaurants(1, 1);
    return page.items[0] ?? null;
  }, []);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setRestaurant(await fetchRestaurant());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load restaurants");
    } finally {
      setIsLoading(false);
    }
  }, [fetchRestaurant]);

  useEffect(() => {
    let active = true;

    const fetch = async () => {
      try {
        const nextRestaurant = await fetchRestaurant();
        if (active) setRestaurant(nextRestaurant);
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : "Failed to load restaurants");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void fetch();
    return () => {
      active = false;
    };
  }, [fetchRestaurant]);

  const value = useMemo<RestaurantContextValue>(() => {
    return {
      user,
      restaurant,
      refreshRestaurants: load,
      isLoading,
      error,
    };
  }, [user, restaurant, load, isLoading, error]);

  return <RestaurantContext.Provider value={value}>{children}</RestaurantContext.Provider>;
}

export function useRestaurant(): RestaurantContextValue {
  const ctx = useContext(RestaurantContext);
  if (!ctx) {
    throw new Error("useRestaurant must be used inside RestaurantProvider");
  }
  return ctx;
}

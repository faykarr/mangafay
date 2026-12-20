"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { PublicUser } from "@/lib/db/repositories";

export const AVAILABLE_THEMES = [
  { id: "dark", label: "Dark (Default)" },
  { id: "night", label: "Night" },
  { id: "dracula", label: "Dracula" },
  { id: "synthwave", label: "Synthwave" },
  { id: "dim", label: "Dim" },
  { id: "coffee", label: "Coffee" },
  { id: "light", label: "Light" },
  { id: "cupcake", label: "Cupcake" },
  { id: "nord", label: "Nord" },
  { id: "emerald", label: "Emerald" },
] as const;

interface AppContextValue {
  user: PublicUser | null;
  authLoading: boolean;
  theme: string;
  setTheme: (nextTheme: string) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  user: null,
  authLoading: true,
  theme: "dark",
  setTheme: () => {},
  refreshUser: async () => {},
  logout: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setThemeState] = useState<string>("dark");

  const applyTheme = useCallback((next: string) => {
    setThemeState(next);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", next);
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem("mangafay_theme", next);
    }
  }, []);

  const setTheme = useCallback(
    (next: string) => {
      applyTheme(next);
      if (user) {
        fetch("/api/auth/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ preferredTheme: next }),
        }).catch(() => {});
      }
    },
    [applyTheme, user]
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { user: PublicUser | null };
        setUser(data.user);
        if (data.user?.preferredTheme) {
          applyTheme(data.user.preferredTheme);
        }
      }
    } catch {
      // ignore network error
    } finally {
      setAuthLoading(false);
    }
  }, [applyTheme]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("mangafay_theme");
    if (saved) {
      applyTheme(saved);
    } else {
      applyTheme("dark");
    }
    refreshUser();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, [applyTheme, refreshUser]);

  return (
    <AppContext.Provider
      value={{ user, authLoading, theme, setTheme, refreshUser, logout }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}

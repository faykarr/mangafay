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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface AppContextValue {
  user: PublicUser | null;
  authLoading: boolean;
  theme: string;
  setTheme: (nextTheme: string) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  canPromptInstall: boolean;
  isInstalled: boolean;
  triggerInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
}

const AppContext = createContext<AppContextValue>({
  user: null,
  authLoading: true,
  theme: "dark",
  setTheme: () => {},
  refreshUser: async () => {},
  logout: async () => {},
  canPromptInstall: false,
  isInstalled: false,
  triggerInstall: async () => "unavailable",
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setThemeState] = useState<string>("dark");
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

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

  const triggerInstall = useCallback(async () => {
    if (!deferredPrompt) return "unavailable" as const;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (outcome === "accepted") {
      setIsInstalled(true);
    }
    return outcome;
  }, [deferredPrompt]);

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

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);
    if (standalone) {
      setIsInstalled(true);
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [applyTheme, refreshUser]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        theme,
        setTheme,
        refreshUser,
        logout,
        canPromptInstall: Boolean(deferredPrompt),
        isInstalled,
        triggerInstall,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}

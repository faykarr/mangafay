"use client";

import { Palette, Check } from "lucide-react";
import { AVAILABLE_THEMES, useApp } from "@/components/providers/AppProvider";

export function ThemeSwitcher() {
  const { theme, setTheme } = useApp();

  return (
    <div className="dropdown dropdown-end">
      <div
        tabIndex={0}
        role="button"
        className="btn btn-ghost btn-sm gap-1.5"
        aria-label="Ganti Tema"
        title="Ganti Tema Warna"
      >
        <Palette className="h-4 w-4" />
        <span className="hidden md:inline text-xs capitalize">{theme}</span>
      </div>
      <ul
        tabIndex={0}
        className="dropdown-content menu bg-base-200 rounded-box z-50 w-52 p-2 shadow-xl border border-base-300 mt-2 max-h-80 overflow-y-auto flex-nowrap"
      >
        <li className="menu-title text-xs">Pilih Tema</li>
        {AVAILABLE_THEMES.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => setTheme(item.id)}
              className={`flex items-center justify-between ${
                theme === item.id ? "active font-semibold" : ""
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  data-theme={item.id}
                  className="bg-base-100 border border-base-300 rounded-btn flex gap-0.5 p-1"
                >
                  <span className="w-1.5 h-3 rounded-xs bg-primary" />
                  <span className="w-1.5 h-3 rounded-xs bg-secondary" />
                  <span className="w-1.5 h-3 rounded-xs bg-accent" />
                </span>
                <span className="text-sm">{item.label}</span>
              </span>
              {theme === item.id && <Check className="h-3.5 w-3.5 text-primary" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

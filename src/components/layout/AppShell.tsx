"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Compass,
  History,
  Library,
  LogIn,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  Tv,
  User,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useApp();
  const [searchInput, setSearchInput] = useState("");

  // Fullscreen distraction-free mode on reader pages
  if (pathname.startsWith("/read/")) {
    return <>{children}</>;
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) return;
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  const navItems = [
    { href: "/", label: "Komik", icon: Compass },
    { href: "/anime", label: "Anime", icon: Tv },
    { href: "/search", label: "Cari", icon: Search },
    { href: "/library", label: "Library", icon: Library },
    { href: "/history", label: "Riwayat", icon: History },
    { href: "/settings", label: "Sumber", icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-base-100 text-base-content pb-16 md:pb-0">
      <header className="sticky top-0 z-40 border-b border-base-300 bg-base-200/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <Link href="/" className="btn btn-ghost btn-sm px-2 text-base sm:text-lg font-bold tracking-tight">
              <BookOpen className="h-5 w-5 text-primary" />
              <span>MangaFay</span>
              <span className="badge badge-success badge-xs hidden xl:inline-flex gap-1">
                <ShieldCheck className="h-3 w-3" />
                No Ads
              </span>
            </Link>
          </div>

          <nav className="hidden lg:flex items-center min-w-0">
            <ul className="menu menu-horizontal menu-sm px-1 gap-0.5 flex-nowrap">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`whitespace-nowrap ${
                        active ? "menu-active font-semibold" : ""
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <form onSubmit={handleSearch} className="hidden xl:flex items-center">
              <label className="input input-sm input-bordered flex items-center gap-2 w-48">
                <Search className="h-3.5 w-3.5 opacity-60" />
                <input
                  type="search"
                  placeholder="Cari manga / Marvel..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="grow text-xs"
                />
              </label>
            </form>

            <InstallAppButton variant="navbar" />

            <ThemeSwitcher />

            {user ? (
              <div className="dropdown dropdown-end">
                <div
                  tabIndex={0}
                  role="button"
                  className="btn btn-ghost btn-sm gap-1.5 px-2"
                >
                  <div className="avatar avatar-placeholder">
                    <div className="bg-primary text-primary-content w-6 rounded-full text-xs">
                      <span>{user.username.slice(0, 1).toUpperCase()}</span>
                    </div>
                  </div>
                  <span className="hidden md:inline text-xs font-medium max-w-20 truncate">
                    {user.username}
                  </span>
                </div>
                <ul
                  tabIndex={0}
                  className="dropdown-content menu bg-base-200 rounded-box z-50 w-48 p-2 shadow-xl border border-base-300 mt-2"
                >
                  <li className="menu-title text-xs truncate">{user.email}</li>
                  <li>
                    <Link href="/library">
                      <Library className="h-4 w-4" />
                      Library Saya
                    </Link>
                  </li>
                  <li>
                    <Link href="/history">
                      <History className="h-4 w-4" />
                      Riwayat Baca
                    </Link>
                  </li>
                  <li>
                    <Link href="/settings">
                      <Settings className="h-4 w-4" />
                      Pengaturan Sumber
                    </Link>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={async () => {
                        await logout();
                        router.refresh();
                      }}
                      className="text-error"
                    >
                      <LogOut className="h-4 w-4" />
                      Keluar
                    </button>
                  </li>
                </ul>
              </div>
            ) : (
              <Link href="/login" className="btn btn-primary btn-sm gap-1">
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Masuk</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 py-5">
        {children}
      </main>

      <footer className="hidden md:block border-t border-base-300 bg-base-200/60 py-4 text-center text-xs text-base-content/60">
        MangaFay — Pembaca Manga & Komik Marvel Sub Indo 100% Bebas Iklan • Multi-Source Modular
      </footer>

      {/* Mobile Bottom Dock */}
      <nav className="dock dock-sm lg:hidden bg-base-200 border-t border-base-300 z-40">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? "dock-active text-primary" : ""}
            >
              <Icon className="h-5 w-5" />
              <span className="dock-label">{item.label}</span>
            </Link>
          );
        })}
        {!user && (
          <Link
            href="/login"
            className={pathname.startsWith("/login") ? "dock-active text-primary" : ""}
          >
            <User className="h-5 w-5" />
            <span className="dock-label">Akun</span>
          </Link>
        )}
      </nav>
    </div>
  );
}

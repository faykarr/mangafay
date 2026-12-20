"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { BookOpen, Library as LibraryIcon, LogIn, Trash2, Tv } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkRecord, BookmarkStatus } from "@/lib/db/repositories";
import type { AnimeWatchlistRecord, WatchlistStatus } from "@/lib/db/anime-repositories";

const COMIC_TABS: Array<{ id: "all" | BookmarkStatus; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "reading", label: "Sedang Dibaca" },
  { id: "plan_to_read", label: "Rencana Baca" },
  { id: "completed", label: "Selesai" },
];

const ANIME_TABS: Array<{ id: "all" | WatchlistStatus; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "watching", label: "Sedang Ditonton" },
  { id: "plan_to_watch", label: "Rencana Tonton" },
  { id: "completed", label: "Selesai" },
];

export default function LibraryPage() {
  const { user, authLoading } = useApp();
  const [section, setSection] = useState<"comic" | "anime">("comic");
  const [comicTab, setComicTab] = useState<"all" | BookmarkStatus>("all");
  const [animeTab, setAnimeTab] = useState<"all" | WatchlistStatus>("all");

  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [watchlist, setWatchlist] = useState<AnimeWatchlistRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) {
      setBookmarks([]);
      setWatchlist([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (section === "comic") {
        const url =
          comicTab === "all" ? "/api/library" : `/api/library?status=${comicTab}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = (await res.json()) as { bookmarks: BookmarkRecord[] };
          setBookmarks(data.bookmarks || []);
        }
      } else {
        const url =
          animeTab === "all"
            ? "/api/anime/watchlist"
            : `/api/anime/watchlist?status=${animeTab}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = (await res.json()) as { watchlist: AnimeWatchlistRecord[] };
          setWatchlist(data.watchlist || []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user, section, comicTab, animeTab]);

  useEffect(() => {
    if (!authLoading) {
      loadData();
    }
  }, [authLoading, loadData]);

  const handleDeleteComic = async (sourceId: string, comicId: string) => {
    await fetch(
      `/api/library?sourceId=${encodeURIComponent(
        sourceId
      )}&comicId=${encodeURIComponent(comicId)}`,
      { method: "DELETE" }
    );
    setBookmarks((prev) =>
      prev.filter((b) => !(b.sourceId === sourceId && b.comicId === comicId))
    );
  };

  const handleDeleteAnime = async (sourceId: string, animeId: string) => {
    await fetch(
      `/api/anime/watchlist?sourceId=${encodeURIComponent(
        sourceId
      )}&animeId=${encodeURIComponent(animeId)}`,
      { method: "DELETE" }
    );
    setWatchlist((prev) =>
      prev.filter((w) => !(w.sourceId === sourceId && w.animeId === animeId))
    );
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-lg mx-auto my-12 card bg-base-200 border border-base-300">
        <div className="card-body items-center text-center gap-3">
          <LibraryIcon className="h-12 w-12 text-primary opacity-80" />
          <h1 className="card-title text-xl">Masuk untuk Sinkronisasi Library</h1>
          <p className="text-sm text-base-content/70">
            Kamu tetap bisa baca komik & nonton anime gratis tanpa login. Masuk atau daftar akun untuk menyimpan koleksi Library & Watchlist antar perangkat.
          </p>
          <div className="card-actions pt-2">
            <Link href="/login" className="btn btn-primary gap-2">
              <LogIn className="h-4 w-4" />
              Masuk / Daftar
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <LibraryIcon className="h-6 w-6 text-primary" />
            Library & Watchlist
          </h1>
          <p className="text-sm text-base-content/70">
            Koleksi manga, komik Marvel, dan anime yang kamu simpan.
          </p>
        </div>

        <div className="join">
          <button
            type="button"
            onClick={() => setSection("comic")}
            className={`btn btn-sm join-item gap-1.5 ${
              section === "comic" ? "btn-primary" : "btn-ghost bg-base-200"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Komik
          </button>
          <button
            type="button"
            onClick={() => setSection("anime")}
            className={`btn btn-sm join-item gap-1.5 ${
              section === "anime" ? "btn-primary" : "btn-ghost bg-base-200"
            }`}
          >
            <Tv className="h-4 w-4" />
            Anime
          </button>
        </div>
      </div>

      {/* Status Filter Tabs */}
      {section === "comic" ? (
        <div role="tablist" className="tabs tabs-box bg-base-200 p-1 w-fit">
          {COMIC_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              onClick={() => setComicTab(t.id)}
              className={`tab tab-sm ${
                comicTab === t.id ? "tab-active font-semibold" : ""
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      ) : (
        <div role="tablist" className="tabs tabs-box bg-base-200 p-1 w-fit">
          {ANIME_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              onClick={() => setAnimeTab(t.id)}
              className={`tab tab-sm ${
                animeTab === t.id ? "tab-active font-semibold" : ""
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton aspect-[2/3] w-full rounded-box" />
          ))}
        </div>
      ) : section === "comic" ? (
        bookmarks.length === 0 ? (
          <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-3">
            <BookOpen className="h-10 w-10 mx-auto opacity-40" />
            <p className="text-sm text-base-content/70">
              Belum ada komik di kategori ini.
            </p>
            <Link href="/" className="btn btn-sm btn-primary">
              Jelajah Komik
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {bookmarks.map((item) => (
              <div
                key={item.id}
                className="card card-sm bg-base-200 border border-base-300 overflow-hidden"
              >
                <Link
                  href={`/comic/${encodeURIComponent(
                    item.sourceId
                  )}/${encodeURIComponent(item.comicId)}`}
                  className="block"
                >
                  <figure className="relative aspect-[2/3] bg-base-300">
                    {item.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center opacity-40">
                        <BookOpen className="h-10 w-10" />
                      </div>
                    )}
                    <span className="badge badge-xs badge-primary absolute top-2 left-2 capitalize">
                      {item.category}
                    </span>
                  </figure>
                </Link>
                <div className="card-body p-3 gap-2">
                  <Link
                    href={`/comic/${encodeURIComponent(
                      item.sourceId
                    )}/${encodeURIComponent(item.comicId)}`}
                    className="font-semibold text-sm line-clamp-2 hover:text-primary"
                  >
                    {item.title}
                  </Link>
                  <div className="flex items-center justify-between pt-1">
                    <span className="badge badge-ghost badge-xs">
                      {item.status.replace("_", " ")}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteComic(item.sourceId, item.comicId)}
                      className="btn btn-ghost btn-xs btn-square text-error"
                      title="Hapus dari Library"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : watchlist.length === 0 ? (
        <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-3">
          <Tv className="h-10 w-10 mx-auto opacity-40" />
          <p className="text-sm text-base-content/70">
            Belum ada anime di Watchlist kategori ini.
          </p>
          <Link href="/anime" className="btn btn-sm btn-primary">
            Jelajah Anime
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {watchlist.map((item) => (
            <div
              key={item.id}
              className="card card-sm bg-base-200 border border-base-300 overflow-hidden"
            >
              <Link
                href={`/anime/${encodeURIComponent(
                  item.sourceId
                )}/${encodeURIComponent(item.animeId)}`}
                className="block"
              >
                <figure className="relative aspect-[2/3] bg-base-300">
                  {item.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center opacity-40">
                      <Tv className="h-10 w-10" />
                    </div>
                  )}
                  <span className="badge badge-xs badge-success absolute top-2 left-2">
                    Anime
                  </span>
                </figure>
              </Link>
              <div className="card-body p-3 gap-2">
                <Link
                  href={`/anime/${encodeURIComponent(
                    item.sourceId
                  )}/${encodeURIComponent(item.animeId)}`}
                  className="font-semibold text-sm line-clamp-2 hover:text-primary"
                >
                  {item.title}
                </Link>
                <div className="flex items-center justify-between pt-1">
                  <span className="badge badge-ghost badge-xs">
                    {item.status.replace(/_/g, " ")}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteAnime(item.sourceId, item.animeId)}
                    className="btn btn-ghost btn-xs btn-square text-error"
                    title="Hapus dari Watchlist"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

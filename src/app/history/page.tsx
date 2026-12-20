"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, History as HistoryIcon, Play, Trash2, Tv } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ReadingHistoryRecord } from "@/lib/db/repositories";
import type { AnimeWatchHistoryRecord } from "@/lib/db/anime-repositories";

export default function HistoryPage() {
  const { user, authLoading } = useApp();
  const [section, setSection] = useState<"comic" | "anime">("comic");
  const [comicItems, setComicItems] = useState<ReadingHistoryRecord[]>([]);
  const [animeItems, setAnimeItems] = useState<AnimeWatchHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    if (section === "comic") {
      if (user) {
        fetch("/api/history")
          .then((r) => r.json())
          .then((data: { history?: ReadingHistoryRecord[] }) => {
            setComicItems(data.history || []);
          })
          .finally(() => setLoading(false));
      } else {
        try {
          const raw = window.localStorage.getItem("mangafay_guest_history");
          setComicItems(raw ? (JSON.parse(raw) as ReadingHistoryRecord[]) : []);
        } catch {
          setComicItems([]);
        } finally {
          setLoading(false);
        }
      }
    } else {
      if (user) {
        fetch("/api/anime/history")
          .then((r) => r.json())
          .then((data: { history?: AnimeWatchHistoryRecord[] }) => {
            setAnimeItems(data.history || []);
          })
          .finally(() => setLoading(false));
      } else {
        try {
          const raw = window.localStorage.getItem("mangafay_guest_anime_history");
          setAnimeItems(
            raw ? (JSON.parse(raw) as AnimeWatchHistoryRecord[]) : []
          );
        } catch {
          setAnimeItems([]);
        } finally {
          setLoading(false);
        }
      }
    }
  }, [user, authLoading, section]);

  const handleRemoveComic = async (sourceId: string, comicId: string) => {
    if (user) {
      await fetch(
        `/api/history?sourceId=${encodeURIComponent(
          sourceId
        )}&comicId=${encodeURIComponent(comicId)}`,
        { method: "DELETE" }
      );
    } else {
      const next = comicItems.filter(
        (i) => !(i.sourceId === sourceId && i.comicId === comicId)
      );
      window.localStorage.setItem("mangafay_guest_history", JSON.stringify(next));
    }
    setComicItems((prev) =>
      prev.filter((i) => !(i.sourceId === sourceId && i.comicId === comicId))
    );
  };

  const handleRemoveAnime = async (sourceId: string, animeId: string) => {
    if (user) {
      await fetch(
        `/api/anime/history?sourceId=${encodeURIComponent(
          sourceId
        )}&animeId=${encodeURIComponent(animeId)}`,
        { method: "DELETE" }
      );
    } else {
      const next = animeItems.filter(
        (i) => !(i.sourceId === sourceId && i.animeId === animeId)
      );
      window.localStorage.setItem(
        "mangafay_guest_anime_history",
        JSON.stringify(next)
      );
    }
    setAnimeItems((prev) =>
      prev.filter((i) => !(i.sourceId === sourceId && i.animeId === animeId))
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <HistoryIcon className="h-6 w-6 text-primary" />
            Riwayat Baca & Tonton
          </h1>
          <p className="text-sm text-base-content/70">
            {user
              ? "Tersinkronisasi otomatis ke akunmu."
              : "Tersimpan lokal di browser ini (login untuk sinkronisasi antar perangkat)."}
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

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-24 w-full rounded-box" />
          ))}
        </div>
      ) : section === "comic" ? (
        comicItems.length === 0 ? (
          <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-3">
            <BookOpen className="h-10 w-10 mx-auto opacity-40" />
            <p className="text-sm text-base-content/70">
              Belum ada riwayat baca komik.
            </p>
            <Link href="/" className="btn btn-sm btn-primary">
              Jelajah Komik
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {comicItems.map((h) => {
              const pct = Math.min(
                100,
                Math.round(((h.pageIndex + 1) / Math.max(1, h.totalPages)) * 100)
              );
              return (
                <div
                  key={`${h.sourceId}-${h.comicId}`}
                  className="card card-side card-sm bg-base-200 border border-base-300 overflow-hidden"
                >
                  <figure className="w-20 sm:w-24 shrink-0 bg-base-300">
                    {h.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={h.coverUrl}
                        alt={h.comicTitle}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center opacity-40">
                        <BookOpen className="h-6 w-6" />
                      </div>
                    )}
                  </figure>
                  <div className="card-body p-3 sm:p-4 justify-between gap-2 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/comic/${encodeURIComponent(
                            h.sourceId
                          )}/${encodeURIComponent(h.comicId)}`}
                          className="font-bold text-sm sm:text-base hover:text-primary line-clamp-1"
                        >
                          {h.comicTitle}
                        </Link>
                        <p className="text-xs text-base-content/70 line-clamp-1">
                          {h.chapterTitle} • Halaman {h.pageIndex + 1} dari{" "}
                          {h.totalPages}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveComic(h.sourceId, h.comicId)}
                        className="btn btn-ghost btn-xs btn-square text-error shrink-0"
                        title="Hapus Riwayat"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 max-w-sm">
                        <progress
                          className="progress progress-primary h-2 flex-1"
                          value={pct}
                          max={100}
                        />
                        <span className="text-xs text-base-content/60 w-9">
                          {pct}%
                        </span>
                      </div>

                      <Link
                        href={`/read/${encodeURIComponent(
                          h.sourceId
                        )}/${encodeURIComponent(h.comicId)}/${encodeURIComponent(
                          h.chapterId
                        )}?page=${h.pageIndex}`}
                        className="btn btn-primary btn-xs sm:btn-sm gap-1 w-fit"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Lanjut Baca
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : animeItems.length === 0 ? (
        <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-3">
          <Tv className="h-10 w-10 mx-auto opacity-40" />
          <p className="text-sm text-base-content/70">
            Belum ada riwayat tonton anime.
          </p>
          <Link href="/anime" className="btn btn-sm btn-primary">
            Jelajah Anime
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {animeItems.map((h) => (
            <div
              key={`${h.sourceId}-${h.animeId}`}
              className="card card-side card-sm bg-base-200 border border-base-300 overflow-hidden"
            >
              <figure className="w-20 sm:w-24 shrink-0 bg-base-300">
                {h.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={h.coverUrl}
                    alt={h.animeTitle}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center opacity-40">
                    <Tv className="h-6 w-6" />
                  </div>
                )}
              </figure>
              <div className="card-body p-3 sm:p-4 justify-between gap-2 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/anime/${encodeURIComponent(
                        h.sourceId
                      )}/${encodeURIComponent(h.animeId)}`}
                      className="font-bold text-sm sm:text-base hover:text-primary line-clamp-1"
                    >
                      {h.animeTitle}
                    </Link>
                    <p className="text-xs text-base-content/70 line-clamp-1">
                      Terakhir ditonton: {h.episodeTitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveAnime(h.sourceId, h.animeId)}
                    className="btn btn-ghost btn-xs btn-square text-error shrink-0"
                    title="Hapus Riwayat"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex justify-end">
                  <Link
                    href={`/watch/${encodeURIComponent(
                      h.sourceId
                    )}/${encodeURIComponent(h.animeId)}/${encodeURIComponent(
                      h.episodeId
                    )}`}
                    className="btn btn-primary btn-xs sm:btn-sm gap-1 w-fit"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Lanjut Tonton
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

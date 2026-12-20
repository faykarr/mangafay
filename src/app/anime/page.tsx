"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  Flame,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Tv,
  X,
} from "lucide-react";
import { AnimeCard } from "@/components/anime/AnimeCard";
import { useApp } from "@/components/providers/AppProvider";
import type { AnimeExploreMode, AnimeSummary, ScheduleDay } from "@/lib/anime/types";
import type { SourceStatusSummary } from "@/lib/sources/registry";
import type { AnimeWatchHistoryRecord } from "@/lib/db/anime-repositories";

type ActiveView = AnimeExploreMode | "schedule";

const DAY_ORDER = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

function getTodayKey(): string {
  const days = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  return days[new Date().getDay()] || "monday";
}

export default function AnimeExplorePage() {
  const { user } = useApp();

  const [view, setView] = useState<ActiveView>("ongoing");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [activeSearch, setActiveSearch] = useState("");

  const [items, setItems] = useState<AnimeSummary[]>([]);
  const [sources, setSources] = useState<SourceStatusSummary[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [schedule, setSchedule] = useState<ScheduleDay[]>([]);
  const [selectedDay, setSelectedDay] = useState<string>(getTodayKey());
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [recentHistory, setRecentHistory] = useState<AnimeWatchHistoryRecord[]>([]);

  const loadExplore = useCallback(
    async (targetPage = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        if (activeSearch) {
          const params = new URLSearchParams({
            q: activeSearch,
            source: sourceFilter,
            page: String(targetPage),
          });
          const res = await fetch(`/api/anime/search?${params.toString()}`);
          if (res.ok) {
            const data = (await res.json()) as {
              items: AnimeSummary[];
              sources: SourceStatusSummary[];
            };
            const incoming = data.items || [];
            setSources(data.sources || []);
            setPage(targetPage);
            if (append) {
              setItems((prev) => {
                const seen = new Set(prev.map((a) => `${a.sourceId}-${a.id}`));
                const fresh = incoming.filter((a) => !seen.has(`${a.sourceId}-${a.id}`));
                setHasMore(fresh.length > 0);
                return [...prev, ...fresh];
              });
            } else {
              setItems(incoming);
              setHasMore(incoming.length > 0);
            }
          }
          return;
        }

        if (view === "schedule") {
          const res = await fetch("/api/anime/schedule");
          if (res.ok) {
            const data = (await res.json()) as { schedule: ScheduleDay[] };
            const sorted = [...(data.schedule || [])].sort(
              (a, b) => DAY_ORDER.indexOf(a.dayKey) - DAY_ORDER.indexOf(b.dayKey)
            );
            setSchedule(sorted);
            if (sorted.length > 0 && !sorted.some((d) => d.dayKey === selectedDay)) {
              setSelectedDay(sorted[0].dayKey);
            }
          }
          return;
        }

        const params = new URLSearchParams({
          mode: view,
          source: sourceFilter,
          page: String(targetPage),
        });
        const res = await fetch(`/api/anime/explore?${params.toString()}`);
        if (res.ok) {
          const data = (await res.json()) as {
            items: AnimeSummary[];
            sources: SourceStatusSummary[];
          };
          const incoming = data.items || [];
          setSources(data.sources || []);
          setPage(targetPage);
          if (append) {
            setItems((prev) => {
              const seen = new Set(prev.map((a) => `${a.sourceId}-${a.id}`));
              const fresh = incoming.filter((a) => !seen.has(`${a.sourceId}-${a.id}`));
              setHasMore(fresh.length > 0);
              return [...prev, ...fresh];
            });
          } else {
            setItems(incoming);
            setHasMore(incoming.length > 0);
          }
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [activeSearch, view, sourceFilter, selectedDay]
  );

  useEffect(() => {
    loadExplore(1, false);
  }, [loadExplore]);

  useEffect(() => {
    if (user) {
      fetch("/api/anime/history")
        .then((r) => r.json())
        .then((data: { history?: AnimeWatchHistoryRecord[] }) => {
          setRecentHistory((data.history || []).slice(0, 4));
        })
        .catch(() => {});
    } else {
      try {
        const raw = window.localStorage.getItem("mangafay_guest_anime_history");
        if (raw) {
          setRecentHistory((JSON.parse(raw) as AnimeWatchHistoryRecord[]).slice(0, 4));
        }
      } catch {
        setRecentHistory([]);
      }
    }
  }, [user]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
  };

  const clearSearch = () => {
    setSearchInput("");
    setActiveSearch("");
  };

  const activeScheduleDay = schedule.find((d) => d.dayKey === selectedDay);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-box bg-base-200 border border-base-300 p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="badge badge-primary badge-sm gap-1">
              <ShieldCheck className="h-3 w-3" />
              Anti Pop-up Player
            </span>
            <span className="badge badge-success badge-sm">Sub Indo Gratis</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Tv className="h-7 w-7 text-primary" />
            Nonton Anime Sub Indo
          </h1>
          <p className="text-sm text-base-content/70 max-w-2xl">
            Streaming anime ongoing, terbaru, dan jadwal rilis mingguan dari berbagai sumber dengan proteksi sandbox anti-iklan pop-up serta Mode Cinema.
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex w-full md:w-auto gap-2">
          <label className="input input-bordered flex items-center gap-2 flex-1 md:w-72">
            <Search className="h-4 w-4 opacity-60" />
            <input
              type="search"
              placeholder="Cari anime... (One Piece, Naruto)"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="grow text-sm"
            />
            {activeSearch && (
              <button
                type="button"
                onClick={clearSearch}
                className="btn btn-ghost btn-xs btn-circle"
                title="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
          <button type="submit" className="btn btn-primary">
            Cari
          </button>
        </form>
      </section>

      {/* Continue Watching */}
      {recentHistory.length > 0 && !activeSearch && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Play className="h-5 w-5 text-primary" />
              Lanjut Tonton
            </h2>
            <Link href="/history" className="link link-hover text-xs text-primary">
              Lihat Semua →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentHistory.map((h) => (
              <Link
                key={`${h.sourceId}-${h.animeId}`}
                href={`/watch/${encodeURIComponent(h.sourceId)}/${encodeURIComponent(
                  h.animeId
                )}/${encodeURIComponent(h.episodeId)}`}
                className="card card-side card-xs bg-base-200 border border-base-300 hover:border-primary/60 overflow-hidden"
              >
                <figure className="w-16 shrink-0 bg-base-300">
                  {h.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={h.coverUrl}
                      alt={h.animeTitle}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center opacity-40">
                      <Tv className="h-5 w-5" />
                    </div>
                  )}
                </figure>
                <div className="card-body p-2.5 justify-center min-w-0">
                  <h3 className="font-semibold text-xs line-clamp-1">
                    {h.animeTitle}
                  </h3>
                  <p className="text-[11px] text-base-content/70 line-clamp-1">
                    {h.episodeTitle}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Navigation Tabs & Source Filter */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {activeSearch ? (
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-lg">
              Hasil pencarian: &ldquo;{activeSearch}&rdquo;
            </h2>
            <button
              type="button"
              onClick={clearSearch}
              className="btn btn-xs btn-ghost border border-base-300"
            >
              Reset
            </button>
          </div>
        ) : (
          <div role="tablist" className="tabs tabs-box bg-base-200 p-1 w-fit max-w-full overflow-x-auto">
            <button
              type="button"
              role="tab"
              onClick={() => setView("ongoing")}
              className={`tab tab-sm sm:tab-md gap-1.5 ${
                view === "ongoing" ? "tab-active font-semibold" : ""
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Ongoing
            </button>
            <button
              type="button"
              role="tab"
              onClick={() => setView("latest")}
              className={`tab tab-sm sm:tab-md gap-1.5 ${
                view === "latest" ? "tab-active font-semibold" : ""
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Terbaru
            </button>
            <button
              type="button"
              role="tab"
              onClick={() => setView("popular")}
              className={`tab tab-sm sm:tab-md gap-1.5 ${
                view === "popular" ? "tab-active font-semibold" : ""
              }`}
            >
              <Tv className="h-3.5 w-3.5" />
              Populer
            </button>
            <button
              type="button"
              role="tab"
              onClick={() => setView("schedule")}
              className={`tab tab-sm sm:tab-md gap-1.5 ${
                view === "schedule" ? "tab-active font-semibold" : ""
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              Jadwal Rilis
            </button>
          </div>
        )}

        {view !== "schedule" && (
          <div className="flex items-center gap-2">
            <select
              className="select select-sm select-bordered bg-base-200"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label="Filter Sumber Anime"
            >
              <option value="all">Semua Sumber Anime</option>
              <option value="sankanime-anime">Sankanime (Sub Indo)</option>
              <option value="otakudesu">Otakudesu (Sub Indo)</option>
              <option value="anoboy">Anoboy (Sub Indo)</option>
              <option value="samehadaku">Samehadaku (Sub Indo)</option>
            </select>
            <button
              type="button"
              onClick={() => loadExplore(1, false)}
              className="btn btn-sm btn-ghost btn-square"
              title="Muat Ulang"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        )}
      </section>

      {/* Source Health Badges */}
      {view !== "schedule" && sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-base-content/60">Status Sumber Anime:</span>
          {sources.map((src) => (
            <span
              key={src.sourceId}
              className={`badge badge-sm gap-1.5 ${
                src.ok ? "badge-ghost border-base-300" : "badge-error badge-soft"
              }`}
              title={src.error}
            >
              <span
                className={`status status-xs ${
                  src.ok ? "status-success" : "status-error"
                }`}
              />
              {src.sourceName}: {src.ok ? `${src.count}` : "Offline"}
            </span>
          ))}
        </div>
      )}

      {/* Weekly Schedule View */}
      {!activeSearch && view === "schedule" ? (
        loading ? (
          <div className="py-12 text-center">
            <span className="loading loading-spinner loading-lg text-primary" />
          </div>
        ) : schedule.length === 0 ? (
          <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-2">
            <Calendar className="h-10 w-10 mx-auto opacity-40" />
            <p className="text-sm text-base-content/70">
              Jadwal rilis mingguan sedang tidak tersedia. Pastikan sumber Anoboy aktif di Settings.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {schedule.map((d) => (
                <button
                  key={d.dayKey}
                  type="button"
                  onClick={() => setSelectedDay(d.dayKey)}
                  className={`btn btn-sm ${
                    selectedDay === d.dayKey ? "btn-primary" : "btn-ghost bg-base-200"
                  }`}
                >
                  {d.dayLabel}
                  <span className="badge badge-xs badge-neutral">
                    {d.items.length}
                  </span>
                </button>
              ))}
            </div>

            {activeScheduleDay && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {activeScheduleDay.items.map((anime) => (
                  <AnimeCard
                    key={`${anime.sourceId}-${anime.id}`}
                    anime={anime}
                  />
                ))}
              </div>
            )}
          </div>
        )
      ) : loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="skeleton aspect-[2/3] w-full rounded-box" />
              <div className="skeleton h-4 w-4/5" />
              <div className="skeleton h-3 w-1/2" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-3">
          <Tv className="h-10 w-10 mx-auto opacity-40" />
          <h3 className="font-semibold">Tidak ada anime yang ditemukan</h3>
          <p className="text-sm text-base-content/60">
            Coba kata kunci lain atau cek status sumber anime di halaman Pengaturan.
          </p>
          <Link href="/settings" className="btn btn-sm btn-primary">
            Cek Sumber Anime
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {items.map((anime) => (
              <AnimeCard key={`${anime.sourceId}-${anime.id}`} anime={anime} />
            ))}
          </div>

          {hasMore && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => loadExplore(page + 1, true)}
                className="btn btn-primary btn-wide gap-2"
              >
                {loadingMore ? (
                  <>
                    <span className="loading loading-spinner loading-sm" />
                    Memuat halaman {page + 1}...
                  </>
                ) : (
                  <>Muat Lebih Banyak (Halaman {page + 1})</>
                )}
              </button>
              <span className="text-xs text-base-content/60">
                Menampilkan {items.length} anime
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

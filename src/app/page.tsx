"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Flame,
  Clock,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { ComicCard } from "@/components/comics/ComicCard";
import { useApp } from "@/components/providers/AppProvider";
import type { ComicSummary, ExploreCategoryFilter } from "@/lib/sources/types";
import type { SourceStatusSummary } from "@/lib/sources/registry";
import type { ReadingHistoryRecord } from "@/lib/db/repositories";

const CATEGORIES: Array<{ id: ExploreCategoryFilter; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "manga", label: "Manga" },
  { id: "manhwa", label: "Manhwa" },
  { id: "marvel", label: "Komik Marvel" },
];

export default function HomePage() {
  const { user } = useApp();
  const [category, setCategory] = useState<ExploreCategoryFilter>("all");
  const [mode, setMode] = useState<"popular" | "latest">("popular");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [items, setItems] = useState<ComicSummary[]>([]);
  const [sources, setSources] = useState<SourceStatusSummary[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentHistory, setRecentHistory] = useState<ReadingHistoryRecord[]>([]);

  const loadExplore = useCallback(
    async (targetPage = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          mode,
          category,
          source: sourceFilter,
          page: String(targetPage),
        });
        const res = await fetch(`/api/comics/explore?${params.toString()}`);
        if (!res.ok) throw new Error("Gagal mengambil katalog komik");
        const data = (await res.json()) as {
          items: ComicSummary[];
          sources: SourceStatusSummary[];
        };
        const incoming = data.items || [];
        setSources(data.sources || []);
        setPage(targetPage);

        if (append) {
          setItems((prev) => {
            const seen = new Set(prev.map((c) => `${c.sourceId}-${c.id}`));
            const fresh = incoming.filter((c) => !seen.has(`${c.sourceId}-${c.id}`));
            setHasMore(fresh.length > 0);
            return [...prev, ...fresh];
          });
        } else {
          setItems(incoming);
          setHasMore(incoming.length > 0);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [category, mode, sourceFilter]
  );

  useEffect(() => {
    loadExplore(1, false);
  }, [loadExplore]);

  useEffect(() => {
    if (user) {
      fetch("/api/history")
        .then((r) => r.json())
        .then((data: { history?: ReadingHistoryRecord[] }) => {
          setRecentHistory((data.history || []).slice(0, 4));
        })
        .catch(() => {});
    } else {
      try {
        const raw = window.localStorage.getItem("mangafay_guest_history");
        if (raw) {
          const parsed = JSON.parse(raw) as ReadingHistoryRecord[];
          setRecentHistory(parsed.slice(0, 4));
        }
      } catch {
        setRecentHistory([]);
      }
    }
  }, [user]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-box bg-base-200 border border-base-300 p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="badge badge-primary badge-sm gap-1">
              <Sparkles className="h-3 w-3" />
              Bebas Iklan 100%
            </span>
            <span className="badge badge-outline badge-sm">Sub Indo Prioritas</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Baca Manga & Komik Marvel Tanpa Gangguan
          </h1>
          <p className="text-sm text-base-content/70 max-w-2xl">
            Agregasi otomatis dari berbagai sumber. Semua iklan, pop-up, dan pelacak dibersihkan di server sebelum sampai ke layarmu.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/search" className="btn btn-primary btn-sm sm:btn-md gap-2">
            <Search className="h-4 w-4" />
            Cari Lintas Sumber
          </Link>
          <Link href="/settings" className="btn btn-ghost btn-sm sm:btn-md border border-base-300">
            Atur Sumber
          </Link>
        </div>
      </section>

      {/* Continue Reading Section */}
      {recentHistory.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              Lanjut Baca
            </h2>
            <Link href="/history" className="link link-hover text-xs text-primary">
              Lihat Semua →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentHistory.map((h) => (
              <Link
                key={`${h.sourceId}-${h.comicId}`}
                href={`/read/${encodeURIComponent(h.sourceId)}/${encodeURIComponent(
                  h.comicId
                )}/${encodeURIComponent(h.chapterId)}?page=${h.pageIndex}`}
                className="card card-side card-xs bg-base-200 border border-base-300 hover:border-primary/60 overflow-hidden"
              >
                <figure className="w-16 shrink-0 bg-base-300">
                  {h.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={h.coverUrl}
                      alt={h.comicTitle}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <BookOpen className="h-5 w-5 opacity-40" />
                    </div>
                  )}
                </figure>
                <div className="card-body p-2.5 justify-between min-w-0">
                  <div>
                    <h3 className="font-semibold text-xs line-clamp-1">
                      {h.comicTitle}
                    </h3>
                    <p className="text-[11px] text-base-content/70 line-clamp-1">
                      {h.chapterTitle}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-base-content/60">
                      <span>Hal. {h.pageIndex + 1}/{h.totalPages}</span>
                      <span>{Math.round(((h.pageIndex + 1) / Math.max(1, h.totalPages)) * 100)}%</span>
                    </div>
                    <progress
                      className="progress progress-primary h-1.5 w-full"
                      value={h.pageIndex + 1}
                      max={Math.max(1, h.totalPages)}
                    />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div role="tablist" className="tabs tabs-box bg-base-200 p-1 w-fit max-w-full overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              onClick={() => setCategory(cat.id)}
              className={`tab tab-sm sm:tab-md whitespace-nowrap ${
                category === cat.id ? "tab-active font-semibold" : ""
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="join">
            <button
              type="button"
              onClick={() => setMode("popular")}
              className={`btn btn-sm join-item gap-1 ${
                mode === "popular" ? "btn-primary" : "btn-ghost bg-base-200"
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Populer
            </button>
            <button
              type="button"
              onClick={() => setMode("latest")}
              className={`btn btn-sm join-item gap-1 ${
                mode === "latest" ? "btn-primary" : "btn-ghost bg-base-200"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Terbaru
            </button>
          </div>

          <select
            className="select select-sm select-bordered bg-base-200"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            aria-label="Filter Sumber"
          >
            <option value="all">Semua Sumber Aktif</option>
            <option value="sankanime">Sankanime (Sub Indo)</option>
            <option value="komikindo">KomikIndo (Sub Indo)</option>
            <option value="komiku">Komiku (Sub Indo)</option>
            <option value="marvel-comics">Komik Marvel & Barat</option>
            <option value="mangadex">MangaDex (Opsional)</option>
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
      </section>

      {/* Source Health Badges */}
      {sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-base-content/60">Status Sumber:</span>
          {sources.map((src) => (
            <span
              key={src.sourceId}
              className={`badge badge-sm gap-1.5 ${
                src.ok ? "badge-ghost border-base-300" : "badge-error badge-soft"
              }`}
              title={src.error || `${src.count} komik dimuat`}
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

      {/* Error State */}
      {error && (
        <div role="alert" className="alert alert-error">
          <AlertCircle className="h-5 w-5" />
          <span>{error}</span>
          <button type="button" onClick={() => loadExplore(1, false)} className="btn btn-sm">
            Coba Lagi
          </button>
        </div>
      )}

      {/* Comics Grid */}
      {loading ? (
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
          <BookOpen className="h-10 w-10 mx-auto opacity-40" />
          <h3 className="font-semibold">Belum ada komik yang dimuat</h3>
          <p className="text-sm text-base-content/60 max-w-md mx-auto">
            Coba pilih kategori lain, aktifkan sumber lain di halaman Pengaturan Sumber, atau gunakan pencarian lintas sumber.
          </p>
          <div className="flex justify-center gap-2">
            <Link href="/settings" className="btn btn-sm btn-primary">
              Cek Pengaturan Sumber
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {items.map((comic) => (
              <ComicCard key={`${comic.sourceId}-${comic.id}`} comic={comic} />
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
                Menampilkan {items.length} judul
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

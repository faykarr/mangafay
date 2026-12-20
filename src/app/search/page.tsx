"use client";

import React, { Suspense, useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search as SearchIcon, Sparkles, BookOpen } from "lucide-react";
import { ComicCard } from "@/components/comics/ComicCard";
import type { ComicSummary, ExploreCategoryFilter } from "@/lib/sources/types";
import type { SourceStatusSummary } from "@/lib/sources/registry";

const QUICK_SUGGESTIONS = [
  "One Piece",
  "Solo Leveling",
  "Spider-Man",
  "Deadpool",
  "Avengers",
  "Jujutsu Kaisen",
];

function SearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQuery = searchParams.get("q") || "";

  const [queryInput, setQueryInput] = useState(initialQuery);
  const [category, setCategory] = useState<ExploreCategoryFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [items, setItems] = useState<ComicSummary[]>([]);
  const [sources, setSources] = useState<SourceStatusSummary[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState("");

  const executeSearch = useCallback(
    async (
      q: string,
      cat: ExploreCategoryFilter,
      src: string,
      targetPage = 1,
      append = false
    ) => {
      const trimmed = q.trim();
      if (!trimmed) {
        setItems([]);
        setSources([]);
        setSearchedQuery("");
        setHasMore(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      setSearchedQuery(trimmed);
      try {
        const params = new URLSearchParams({
          q: trimmed,
          category: cat,
          source: src,
          page: String(targetPage),
        });
        const res = await fetch(`/api/comics/search?${params.toString()}`);
        if (res.ok) {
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
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    setQueryInput(initialQuery);
    if (initialQuery) {
      executeSearch(initialQuery, category, sourceFilter, 1, false);
    }
  }, [initialQuery, category, sourceFilter, executeSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = queryInput.trim();
    if (!q) return;
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <SearchIcon className="h-6 w-6 text-primary" />
          Pencarian Lintas Sumber
        </h1>
        <p className="text-sm text-base-content/70">
          Cari judul Manga, Manhwa, atau Komik Marvel di semua sumber aktif secara bersamaan.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <label className="input input-bordered flex items-center gap-2 flex-1">
          <SearchIcon className="h-4 w-4 opacity-60" />
          <input
            type="search"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Ketik judul komik... misal: Spider-Man, One Piece, Solo Leveling"
            className="grow"
            autoFocus
          />
        </label>

        <select
          className="select select-bordered"
          value={category}
          onChange={(e) => setCategory(e.target.value as ExploreCategoryFilter)}
        >
          <option value="all">Semua Kategori</option>
          <option value="manga">Manga</option>
          <option value="manhwa">Manhwa</option>
          <option value="marvel">Komik Marvel</option>
        </select>

        <select
          className="select select-bordered"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
        >
          <option value="all">Semua Sumber</option>
          <option value="sankanime">Sankanime</option>
          <option value="komikindo">KomikIndo</option>
          <option value="komiku">Komiku</option>
          <option value="marvel-comics">Komik Marvel</option>
          <option value="mangadex">MangaDex</option>
        </select>

        <button type="submit" className="btn btn-primary gap-1.5">
          <SearchIcon className="h-4 w-4" />
          Cari
        </button>
      </form>

      {/* Quick Suggestions */}
      {!searchedQuery && (
        <div className="space-y-2">
          <span className="text-xs text-base-content/60 flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5" />
            Pencarian Populer:
          </span>
          <div className="flex flex-wrap gap-2">
            {QUICK_SUGGESTIONS.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => router.push(`/search?q=${encodeURIComponent(term)}`)}
                className="btn btn-xs sm:btn-sm btn-soft"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Source Result Summary */}
      {sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-base-content/60">Hasil per sumber:</span>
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
              {src.sourceName}: {src.ok ? `${src.count} judul` : "Gagal"}
            </span>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="skeleton aspect-[2/3] w-full rounded-box" />
              <div className="skeleton h-4 w-4/5" />
            </div>
          ))}
        </div>
      ) : searchedQuery && items.length === 0 ? (
        <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-2">
          <BookOpen className="h-10 w-10 mx-auto opacity-40" />
          <h3 className="font-semibold">
            Tidak ditemukan hasil untuk &ldquo;{searchedQuery}&rdquo;
          </h3>
          <p className="text-sm text-base-content/60">
            Coba kata kunci bahasa Inggris atau singkat judulnya (misal &ldquo;Spider-Man&rdquo; atau &ldquo;Avengers&rdquo;).
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {items.map((comic) => (
              <ComicCard key={`${comic.sourceId}-${comic.id}`} comic={comic} />
            ))}
          </div>

          {hasMore && searchedQuery && (
            <div className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() =>
                  executeSearch(searchedQuery, category, sourceFilter, page + 1, true)
                }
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
                Menampilkan {items.length} hasil
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center">
          <span className="loading loading-spinner loading-lg text-primary" />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}

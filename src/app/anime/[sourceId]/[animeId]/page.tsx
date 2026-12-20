"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  Play,
  Search,
  Trash2,
  Tv,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { AnimeDetail } from "@/lib/anime/types";
import type {
  AnimeWatchHistoryRecord,
  AnimeWatchlistRecord,
  WatchlistStatus,
} from "@/lib/db/anime-repositories";

const WATCHLIST_LABELS: Record<WatchlistStatus, string> = {
  watching: "Sedang Ditonton",
  plan_to_watch: "Rencana Tonton",
  completed: "Selesai",
};

export default function AnimeDetailPage({
  params,
}: {
  params: Promise<{ sourceId: string; animeId: string }>;
}) {
  const { sourceId, animeId } = use(params);
  const { user } = useApp();

  const [anime, setAnime] = useState<AnimeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [epQuery, setEpQuery] = useState("");
  const [ascending, setAscending] = useState(false);

  const [watchlist, setWatchlist] = useState<AnimeWatchlistRecord | null>(null);
  const [historyItem, setHistoryItem] = useState<AnimeWatchHistoryRecord | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2800);
  };

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(
      `/api/anime/${encodeURIComponent(sourceId)}/${encodeURIComponent(animeId)}`
    )
      .then(async (res) => {
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(d.error || "Gagal memuat detail anime");
        }
        return res.json() as Promise<{ anime: AnimeDetail }>;
      })
      .then((data) => setAnime(data.anime))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Gagal memuat anime")
      )
      .finally(() => setLoading(false));
  }, [sourceId, animeId]);

  useEffect(() => {
    if (!user) return;
    fetch("/api/anime/watchlist")
      .then((r) => r.json())
      .then((data: { watchlist?: AnimeWatchlistRecord[] }) => {
        const found = (data.watchlist || []).find(
          (w) => w.sourceId === sourceId && w.animeId === decodeURIComponent(animeId)
        );
        setWatchlist(found || null);
      })
      .catch(() => {});

    fetch(
      `/api/anime/history?sourceId=${encodeURIComponent(
        sourceId
      )}&animeId=${encodeURIComponent(decodeURIComponent(animeId))}`
    )
      .then((r) => r.json())
      .then((data: { item?: AnimeWatchHistoryRecord | null }) => {
        setHistoryItem(data.item || null);
      })
      .catch(() => {});
  }, [user, sourceId, animeId]);

  const filteredEpisodes = useMemo(() => {
    if (!anime) return [];
    const q = epQuery.trim().toLowerCase();
    const list = q
      ? anime.episodes.filter(
          (ep) =>
            ep.title.toLowerCase().includes(q) ||
            ep.episodeNumber.toLowerCase().includes(q)
        )
      : [...anime.episodes];
    return ascending ? [...list].reverse() : list;
  }, [anime, epQuery, ascending]);

  const handleSaveWatchlist = async (status: WatchlistStatus) => {
    if (!anime) return;
    if (!user) {
      showToast("Silakan login untuk menyimpan ke Watchlist.");
      return;
    }

    const res = await fetch("/api/anime/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceId: anime.sourceId,
        animeId: anime.id,
        title: anime.title,
        coverUrl: anime.coverUrl,
        status,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as { item: AnimeWatchlistRecord };
      setWatchlist(data.item);
      showToast(`Disimpan ke Watchlist (${WATCHLIST_LABELS[status]})`);
    }
  };

  const handleRemoveWatchlist = async () => {
    if (!anime || !user) return;
    const res = await fetch(
      `/api/anime/watchlist?sourceId=${encodeURIComponent(
        anime.sourceId
      )}&animeId=${encodeURIComponent(anime.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setWatchlist(null);
      showToast("Dihapus dari Watchlist");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col md:flex-row gap-6">
        <div className="skeleton w-48 h-72 rounded-box shrink-0" />
        <div className="flex-1 space-y-3">
          <div className="skeleton h-8 w-2/3" />
          <div className="skeleton h-4 w-1/3" />
          <div className="skeleton h-24 w-full" />
        </div>
      </div>
    );
  }

  if (error || !anime) {
    return (
      <div className="space-y-4">
        <Link href="/anime" className="btn btn-ghost btn-sm gap-1">
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Anime
        </Link>
        <div role="alert" className="alert alert-error">
          <span>{error || "Anime tidak ditemukan."}</span>
        </div>
      </div>
    );
  }

  const firstEp = anime.episodes[anime.episodes.length - 1];
  const watchHref = historyItem
    ? `/watch/${encodeURIComponent(anime.sourceId)}/${encodeURIComponent(
        anime.id
      )}/${encodeURIComponent(historyItem.episodeId)}`
    : firstEp
    ? `/watch/${encodeURIComponent(anime.sourceId)}/${encodeURIComponent(
        anime.id
      )}/${encodeURIComponent(firstEp.id)}`
    : null;

  return (
    <div className="space-y-6">
      <Link href="/anime" className="btn btn-ghost btn-sm gap-1.5">
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Jelajah Anime
      </Link>

      <div className="card md:card-side bg-base-200 border border-base-300 overflow-visible">
        <figure className="w-full md:w-56 shrink-0 bg-base-300 aspect-[2/3] md:aspect-auto rounded-t-box md:rounded-l-box md:rounded-tr-none overflow-hidden">
          {anime.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={anime.coverUrl}
              alt={anime.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full min-h-64 flex items-center justify-center opacity-40">
              <Tv className="h-12 w-12" />
            </div>
          )}
        </figure>

        <div className="card-body gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-sm badge-success">Sub Indo</span>
            <span className="badge badge-sm badge-outline">
              {anime.sourceName}
            </span>
            {anime.status && (
              <span className="badge badge-sm badge-ghost">{anime.status}</span>
            )}
          </div>

          <h1 className="card-title text-2xl sm:text-3xl">{anime.title}</h1>

          {anime.studio && (
            <p className="text-xs text-base-content/70">
              Studio: <span className="font-medium">{anime.studio}</span>
            </p>
          )}

          {anime.description && (
            <p className="text-sm text-base-content/80 leading-relaxed line-clamp-6">
              {anime.description}
            </p>
          )}

          {anime.genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {anime.genres.map((g) => (
                <span key={g} className="badge badge-soft badge-xs sm:badge-sm">
                  {g}
                </span>
              ))}
            </div>
          )}

          <div className="card-actions pt-2 flex-wrap">
            {watchHref && (
              <Link href={watchHref} className="btn btn-primary gap-2">
                <Play className="h-4 w-4" />
                {historyItem
                  ? `Lanjut: ${historyItem.episodeTitle}`
                  : "Mulai Nonton"}
              </Link>
            )}

            <div className="dropdown">
              <div
                tabIndex={0}
                role="button"
                className={`btn gap-2 ${
                  watchlist ? "btn-secondary" : "btn-outline"
                }`}
              >
                {watchlist ? (
                  <>
                    <BookmarkCheck className="h-4 w-4" />
                    {WATCHLIST_LABELS[watchlist.status]}
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" />
                    Simpan ke Watchlist
                  </>
                )}
              </div>
              <ul
                tabIndex={0}
                className="dropdown-content menu bg-base-100 rounded-box z-30 w-52 p-2 shadow-xl border border-base-300 mt-1"
              >
                {(["watching", "plan_to_watch", "completed"] as WatchlistStatus[]).map(
                  (st) => (
                    <li key={st}>
                      <button
                        type="button"
                        onClick={() => handleSaveWatchlist(st)}
                      >
                        {WATCHLIST_LABELS[st]}
                      </button>
                    </li>
                  )
                )}
                {watchlist && (
                  <li>
                    <button
                      type="button"
                      onClick={handleRemoveWatchlist}
                      className="text-error"
                    >
                      <Trash2 className="h-4 w-4" />
                      Hapus dari Watchlist
                    </button>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Episode List */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xl font-bold">
            Daftar Episode ({anime.episodes.length})
          </h2>
          <div className="flex items-center gap-2">
            <label className="input input-sm input-bordered flex items-center gap-2">
              <Search className="h-3.5 w-3.5 opacity-60" />
              <input
                type="search"
                placeholder="Cari episode..."
                value={epQuery}
                onChange={(e) => setEpQuery(e.target.value)}
                className="grow text-xs"
              />
            </label>
            <button
              type="button"
              onClick={() => setAscending((prev) => !prev)}
              className="btn btn-sm btn-ghost border border-base-300 gap-1"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {ascending ? "Terlama" : "Terbaru"}
            </button>
          </div>
        </div>

        {filteredEpisodes.length === 0 ? (
          <div className="rounded-box bg-base-200 p-8 text-center text-sm text-base-content/60">
            Belum ada episode yang ditemukan.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {filteredEpisodes.map((ep) => {
              const isLastWatched = historyItem?.episodeId === ep.id;
              return (
                <Link
                  key={ep.id}
                  href={`/watch/${encodeURIComponent(
                    anime.sourceId
                  )}/${encodeURIComponent(anime.id)}/${encodeURIComponent(ep.id)}`}
                  className={`flex items-center justify-between gap-3 p-3 rounded-box border transition-colors ${
                    isLastWatched
                      ? "bg-primary/10 border-primary/50"
                      : "bg-base-200 border-base-300 hover:border-primary/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Play className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{ep.title}</p>
                      {ep.publishedAt && (
                        <p className="text-[11px] text-base-content/60">
                          {ep.publishedAt}
                        </p>
                      )}
                    </div>
                  </div>
                  {isLastWatched && (
                    <span className="badge badge-primary badge-xs shrink-0">
                      Terakhir
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {toastMsg && (
        <div className="toast toast-end toast-bottom z-50">
          <div className="alert alert-info shadow-lg text-sm">
            <span>{toastMsg}</span>
          </div>
        </div>
      )}
    </div>
  );
}

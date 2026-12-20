"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lightbulb,
  LightbulbOff,
  Play,
  RefreshCw,
  Server,
  ShieldCheck,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { CustomVideoPlayer } from "./CustomVideoPlayer";
import type { AnimeDetail, EpisodeStreamData } from "@/lib/anime/types";
import type { AnimeWatchHistoryRecord } from "@/lib/db/anime-repositories";

interface AnimePlayerProps {
  sourceId: string;
  animeId: string;
  episodeId: string;
}

export function AnimePlayer({ sourceId, animeId, episodeId }: AnimePlayerProps) {
  const router = useRouter();
  const { user } = useApp();

  const decodedAnimeId = decodeURIComponent(animeId);
  const decodedEpisodeId = decodeURIComponent(episodeId);

  const [stream, setStream] = useState<EpisodeStreamData | null>(null);
  const [anime, setAnime] = useState<AnimeDetail | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<string>("all");
  const [selectedMirrorId, setSelectedMirrorId] = useState<string>("");
  const [playerKey, setPlayerKey] = useState(0);
  const [useSandbox, setUseSandbox] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedQuality("all");
    setSelectedMirrorId("");

    Promise.all([
      fetch(
        `/api/anime/${encodeURIComponent(sourceId)}/episode/${encodeURIComponent(
          decodedEpisodeId
        )}`
      ).then(async (r) => {
        if (!r.ok) {
          const d = (await r.json().catch(() => ({}))) as { error?: string };
          throw new Error(d.error || "Gagal memuat video episode");
        }
        return r.json() as Promise<{ episode: EpisodeStreamData }>;
      }),
      fetch(
        `/api/anime/${encodeURIComponent(sourceId)}/${encodeURIComponent(
          decodedAnimeId
        )}`
      )
        .then((r) => (r.ok ? (r.json() as Promise<{ anime: AnimeDetail }>) : null))
        .catch(() => null),
    ])
      .then(([epData, animeData]) => {
        if (cancelled) return;
        setStream(epData.episode);
        const qualities = Array.from(
          new Set(
            epData.episode.mirrors
              .map((m) => m.quality)
              .filter((q): q is string => Boolean(q))
          )
        );
        const preferredOrder = ["1080p", "720p", "480p", "360p"];
        const bestQuality =
          preferredOrder.find((q) => qualities.includes(q)) || "all";
        setSelectedQuality(bestQuality);
        const firstMatching =
          bestQuality === "all"
            ? epData.episode.mirrors[0]
            : epData.episode.mirrors.find((m) => m.quality === bestQuality) ||
              epData.episode.mirrors[0];
        if (firstMatching) {
          setSelectedMirrorId(firstMatching.id);
        }
        if (animeData?.anime) {
          setAnime(animeData.anime);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat video");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sourceId, decodedAnimeId, decodedEpisodeId]);

  // Save watch history
  useEffect(() => {
    if (!stream) return;
    const effectiveAnimeId = anime?.id || stream.animeId || decodedAnimeId;
    const payload = {
      sourceId,
      animeId: effectiveAnimeId,
      animeTitle: anime?.title || stream.title,
      coverUrl: anime?.coverUrl || "",
      episodeId: decodedEpisodeId,
      episodeTitle: stream.title,
      episodeNumber:
        stream.title.match(/(?:episode|ep\.?)\s*(\d+(?:\.\d+)?)/i)?.[1] || "",
    };

    if (user) {
      fetch("/api/anime/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => {});
    } else {
      try {
        const raw = window.localStorage.getItem("mangafay_guest_anime_history");
        const existing: AnimeWatchHistoryRecord[] = raw ? JSON.parse(raw) : [];
        const filtered = existing.filter(
          (i) => !(i.sourceId === sourceId && i.animeId === effectiveAnimeId)
        );
        const next: AnimeWatchHistoryRecord[] = [
          {
            id: `${sourceId}-${effectiveAnimeId}`,
            userId: "guest",
            ...payload,
            updatedAt: new Date().toISOString(),
          },
          ...filtered,
        ].slice(0, 30);
        window.localStorage.setItem(
          "mangafay_guest_anime_history",
          JSON.stringify(next)
        );
      } catch {
        // ignore storage errors
      }
    }
  }, [stream, anime, decodedAnimeId, decodedEpisodeId, sourceId, user]);

  const { prevEpId, nextEpId } = useMemo(() => {
    if (anime && anime.episodes.length > 0) {
      const idx = anime.episodes.findIndex((e) => e.id === decodedEpisodeId);
      if (idx !== -1) {
        return {
          nextEpId: idx > 0 ? anime.episodes[idx - 1].id : stream?.nextEpisodeId,
          prevEpId:
            idx < anime.episodes.length - 1
              ? anime.episodes[idx + 1].id
              : stream?.prevEpisodeId,
        };
      }
    }
    return {
      prevEpId: stream?.prevEpisodeId,
      nextEpId: stream?.nextEpisodeId,
    };
  }, [anime, decodedEpisodeId, stream]);

  const goToEpisode = (targetEpId: string) => {
    const targetAnimeId = anime?.id || stream?.animeId || decodedAnimeId;
    router.push(
      `/watch/${encodeURIComponent(sourceId)}/${encodeURIComponent(
        targetAnimeId
      )}/${encodeURIComponent(targetEpId)}`
    );
  };

  const availableQualities = useMemo(() => {
    if (!stream) return [];
    const set = new Set<string>();
    for (const m of stream.mirrors) {
      if (m.quality) set.add(m.quality);
    }
    const order = ["1080p", "720p", "480p", "360p"];
    return Array.from(set).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }, [stream]);

  const filteredMirrors = useMemo(() => {
    if (!stream) return [];
    if (selectedQuality === "all" || availableQualities.length === 0) {
      return stream.mirrors;
    }
    const matched = stream.mirrors.filter((m) => m.quality === selectedQuality);
    return matched.length > 0 ? matched : stream.mirrors;
  }, [stream, selectedQuality, availableQualities]);

  const activeMirror =
    filteredMirrors.find((m) => m.id === selectedMirrorId) ||
    filteredMirrors[0] ||
    null;
  const detailHref = `/anime/${encodeURIComponent(sourceId)}/${encodeURIComponent(
    anime?.id || stream?.animeId || decodedAnimeId
  )}`;

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3">
        <span className="loading loading-spinner loading-lg text-primary" />
        <p className="text-sm text-base-content/70">
          Menyiapkan stream video bebas pop-up...
        </p>
      </div>
    );
  }

  if (error || !stream || !activeMirror) {
    return (
      <div className="space-y-4 max-w-xl mx-auto py-10">
        <div role="alert" className="alert alert-error">
          <span>{error || "Tidak ada mirror video yang tersedia untuk episode ini."}</span>
        </div>
        <div className="flex gap-2">
          <Link href={detailHref} className="btn btn-primary btn-sm">
            Kembali ke Detail Anime
          </Link>
          <Link href="/anime" className="btn btn-ghost btn-sm">
            Jelajah Anime
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 relative">
      {/* Cinema Mode Backdrop */}
      {cinemaMode && (
        <div
          onClick={() => setCinemaMode(false)}
          className="fixed inset-0 bg-black/90 z-40 transition-opacity"
          aria-hidden="true"
        />
      )}

      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link href={detailHref} className="btn btn-ghost btn-sm gap-1">
            <ArrowLeft className="h-4 w-4" />
            Detail
          </Link>
          <div className="min-w-0">
            <h1 className="font-bold text-base sm:text-lg truncate">
              {stream.title}
            </h1>
            {anime && (
              <p className="text-xs text-base-content/60 truncate">
                {anime.title} • {anime.sourceName}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="badge badge-success badge-sm gap-1 hidden sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" />
            Anti Pop-up Aktif
          </span>
          <button
            type="button"
            onClick={() => setCinemaMode((c) => !c)}
            className={`btn btn-sm gap-1.5 relative z-50 ${
              cinemaMode ? "btn-warning" : "btn-ghost border border-base-300"
            }`}
          >
            {cinemaMode ? (
              <>
                <Lightbulb className="h-4 w-4" />
                Nyalakan Lampu
              </>
            ) : (
              <>
                <LightbulbOff className="h-4 w-4" />
                Mode Cinema
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Player + Episode Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className={`space-y-4 ${cinemaMode ? "lg:col-span-12 relative z-50" : "lg:col-span-8"}`}>
          {/* Video Container */}
          <div className="relative w-full aspect-video bg-black rounded-box overflow-hidden border border-base-300 shadow-2xl">
            {activeMirror.type === "direct" ? (
              <CustomVideoPlayer
                key={`${activeMirror.url}-${playerKey}`}
                src={activeMirror.url}
                title={stream.title}
                onEnded={() => {
                  if (nextEpId) goToEpisode(nextEpId);
                }}
              />
            ) : (
              <iframe
                key={`${activeMirror.url}-${playerKey}-${useSandbox}`}
                src={activeMirror.url}
                title={stream.title}
                allowFullScreen
                referrerPolicy="no-referrer"
                {...(useSandbox
                  ? {
                      sandbox:
                        "allow-scripts allow-same-origin allow-presentation allow-forms",
                    }
                  : {})}
                className="w-full h-full border-0"
              />
            )}
          </div>

          {/* Controls & Mirror Selector */}
          <div className="card bg-base-200 border border-base-300">
            <div className="card-body p-4 gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!prevEpId}
                    onClick={() => prevEpId && goToEpisode(prevEpId)}
                    className="btn btn-sm btn-outline gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Eps Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={!nextEpId}
                    onClick={() => nextEpId && goToEpisode(nextEpId)}
                    className="btn btn-sm btn-primary gap-1"
                  >
                    Eps Berikutnya
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeMirror.type === "embed" && (
                    <>
                      <label className="label cursor-pointer gap-1.5 py-0">
                        <input
                          type="checkbox"
                          className="toggle toggle-xs toggle-success"
                          checked={useSandbox}
                          onChange={(e) => setUseSandbox(e.target.checked)}
                        />
                        <span className="text-xs">Sandbox</span>
                      </label>
                      <a
                        href={activeMirror.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-xs sm:btn-sm btn-ghost gap-1"
                        title="Buka di Tab Baru jika embed diblokir"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Tab Baru</span>
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setPlayerKey((k) => k + 1)}
                    className="btn btn-xs sm:btn-sm btn-ghost gap-1"
                    title="Muat Ulang Player"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Muat Ulang
                  </button>
                </div>
              </div>

              {/* Quality & Mirror Switcher */}
              <div className="space-y-3 pt-2 border-t border-base-300">
                {availableQualities.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-base-content/70">
                      Kualitas Video:
                    </span>
                    <div className="join">
                      {availableQualities.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => {
                            setSelectedQuality(q);
                            const firstForQ = stream.mirrors.find(
                              (m) => m.quality === q
                            );
                            if (firstForQ) setSelectedMirrorId(firstForQ.id);
                          }}
                          className={`btn btn-xs join-item ${
                            selectedQuality === q
                              ? "btn-secondary font-bold"
                              : "btn-ghost bg-base-300"
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-base-content/70">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Server className="h-3.5 w-3.5 text-primary" />
                      Pilih Server / Mirror ({filteredMirrors.length}):
                    </span>
                    <span className="badge badge-xs badge-primary">
                      {activeMirror.type === "direct"
                        ? "⚡ MangaFay Custom Player"
                        : useSandbox
                        ? "Sandboxed Embed"
                        : "Direct Embed"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {filteredMirrors.map((mirror) => (
                      <button
                        key={mirror.id}
                        type="button"
                        onClick={() => setSelectedMirrorId(mirror.id)}
                        className={`btn btn-xs sm:btn-sm ${
                          mirror.id === activeMirror.id
                            ? "btn-primary"
                            : "btn-ghost bg-base-300"
                        }`}
                      >
                        {mirror.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Episode List Sidebar */}
        {!cinemaMode && (
          <aside className="lg:col-span-4">
            <div className="card bg-base-200 border border-base-300">
              <div className="card-body p-4 gap-3">
                <h2 className="font-bold text-sm">
                  Daftar Episode ({anime?.episodes.length || 0})
                </h2>
                {anime && anime.episodes.length > 0 ? (
                  <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
                    {anime.episodes.map((ep) => {
                      const active = ep.id === decodedEpisodeId;
                      return (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={() => goToEpisode(ep.id)}
                          className={`w-full text-left flex items-center gap-2 p-2.5 rounded-box text-xs transition-colors border ${
                            active
                              ? "bg-primary text-primary-content border-primary font-semibold"
                              : "bg-base-100 border-base-300 hover:border-primary/50"
                          }`}
                        >
                          <Play className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{ep.title}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-base-content/60">
                    Buka halaman detail anime untuk melihat semua episode.
                  </p>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

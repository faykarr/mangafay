import { fetchWithTimeout } from "@/lib/sources/http";
import { buildProxyImageUrl } from "@/lib/sources/proxy-url";
import {
  dedupeMirrors,
  resolveDirectStreamFromEmbed,
} from "../mirror-utils";
import type {
  AnimeDetail,
  AnimeEpisode,
  AnimeSourceProvider,
  AnimeSummary,
  EpisodeStreamData,
  ScheduleDay,
  VideoMirror,
} from "../types";
import type { HealthCheckResult } from "@/lib/sources/types";

interface SankaAnimeItem {
  title?: string;
  poster?: string;
  episodes?: number | string;
  status?: string;
  score?: string;
  animeId?: string;
  slug?: string;
}

interface SankaScheduleDay {
  day?: string;
  anime_list?: SankaAnimeItem[];
}

interface SankaAnimeDetailData {
  title?: string;
  poster?: string;
  status?: string;
  studios?: string;
  synopsis?: { paragraphs?: string[] } | string;
  genreList?: Array<{ title?: string }>;
  episodeList?: Array<{
    title?: string;
    eps?: number | string;
    date?: string;
    episodeId?: string;
  }>;
}

interface SankaEpisodeData {
  title?: string;
  animeId?: string;
  defaultStreamingUrl?: string;
  hasPrevEpisode?: boolean;
  prevEpisode?: { episodeId?: string } | null;
  hasNextEpisode?: boolean;
  nextEpisode?: { episodeId?: string } | null;
  server?: {
    qualities?: Array<{
      title?: string;
      serverList?: Array<{
        title?: string;
        serverId?: string;
      }>;
    }>;
  };
}

const DAY_KEY_MAP: Record<string, { key: string; label: string }> = {
  senin: { key: "monday", label: "Senin" },
  selasa: { key: "tuesday", label: "Selasa" },
  rabu: { key: "wednesday", label: "Rabu" },
  kamis: { key: "thursday", label: "Kamis" },
  jumat: { key: "friday", label: "Jumat" },
  sabtu: { key: "saturday", label: "Sabtu" },
  minggu: { key: "sunday", label: "Minggu" },
};

function mapAnimeItem(item: SankaAnimeItem): AnimeSummary | null {
  const id = item.animeId || item.slug;
  if (!id || !item.title) return null;
  const rawCoverUrl = item.poster || "";
  return {
    id,
    sourceId: "sankanime-anime",
    sourceName: "Sankanime (Sub Indo)",
    title: item.title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
    rawCoverUrl,
    coverUrl: rawCoverUrl
      ? buildProxyImageUrl(rawCoverUrl, "https://otakudesu.show")
      : "",
    language: "ID",
    latestEpisode: item.episodes ? `Ep. ${item.episodes}` : undefined,
    status: item.status,
    rating: item.score,
  };
}

export const sankanimeAnimeProvider: AnimeSourceProvider = {
  id: "sankanime-anime",

  async getOngoing(baseUrl, page = 1) {
    const res = await fetchWithTimeout(
      `${baseUrl}/anime/ongoing-anime?page=${page}`,
      { timeoutMs: 9000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`Sankanime Anime HTTP ${res.status}`);
    const json = (await res.json()) as { data?: { animeList?: SankaAnimeItem[] } };
    return (json.data?.animeList || [])
      .map(mapAnimeItem)
      .filter((x): x is AnimeSummary => x !== null);
  },

  async getLatest(baseUrl, page = 1) {
    return this.getOngoing(baseUrl, page);
  },

  async getPopular(baseUrl, page = 1) {
    const res = await fetchWithTimeout(
      `${baseUrl}/anime/complete-anime?page=${page}`,
      { timeoutMs: 9000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`Sankanime Anime HTTP ${res.status}`);
    const json = (await res.json()) as { data?: { animeList?: SankaAnimeItem[] } };
    return (json.data?.animeList || [])
      .map(mapAnimeItem)
      .filter((x): x is AnimeSummary => x !== null);
  },

  async search(baseUrl, query) {
    const res = await fetchWithTimeout(
      `${baseUrl}/anime/search/${encodeURIComponent(query)}`,
      { timeoutMs: 9000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`Sankanime Anime Search HTTP ${res.status}`);
    const json = (await res.json()) as { data?: { animeList?: SankaAnimeItem[] } };
    return (json.data?.animeList || [])
      .map(mapAnimeItem)
      .filter((x): x is AnimeSummary => x !== null);
  },

  async getSchedule(baseUrl): Promise<ScheduleDay[]> {
    const res = await fetchWithTimeout(`${baseUrl}/anime/schedule`, {
      timeoutMs: 9000,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Sankanime Schedule HTTP ${res.status}`);
    const json = (await res.json()) as { data?: SankaScheduleDay[] };
    const days: ScheduleDay[] = [];

    for (const entry of json.data || []) {
      const mapped = DAY_KEY_MAP[(entry.day || "").toLowerCase().trim()];
      if (!mapped) continue;
      const items = (entry.anime_list || [])
        .map(mapAnimeItem)
        .filter((x): x is AnimeSummary => x !== null);
      if (items.length > 0) {
        days.push({
          dayKey: mapped.key,
          dayLabel: mapped.label,
          items,
        });
      }
    }

    return days;
  },

  async getAnimeDetail(baseUrl, animeId): Promise<AnimeDetail | null> {
    const res = await fetchWithTimeout(
      `${baseUrl}/anime/anime/${encodeURIComponent(animeId)}`,
      { timeoutMs: 10000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: SankaAnimeDetailData };
    const d = json.data;
    if (!d || !d.title) return null;

    const rawCoverUrl = d.poster || "";
    const description =
      typeof d.synopsis === "string"
        ? d.synopsis
        : (d.synopsis?.paragraphs || []).join("\n\n");
    const genres = (d.genreList || [])
      .map((g) => g.title || "")
      .filter(Boolean);

    const episodes: AnimeEpisode[] = (d.episodeList || [])
      .filter((e) => Boolean(e.episodeId))
      .map((e, idx) => ({
        id: e.episodeId!,
        title: (e.title || `Episode ${e.eps || idx + 1}`)
          .replace(/\s*Subtitle Indonesia$/i, "")
          .trim(),
        episodeNumber: String(e.eps ?? idx + 1),
        publishedAt: e.date || undefined,
      }));

    return {
      id: animeId,
      sourceId: "sankanime-anime",
      sourceName: "Sankanime (Sub Indo)",
      title: d.title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
      rawCoverUrl,
      coverUrl: rawCoverUrl
        ? buildProxyImageUrl(rawCoverUrl, "https://otakudesu.show")
        : "",
      language: "ID",
      status: d.status,
      studio: d.studios,
      description,
      genres,
      episodes,
    };
  },

  async getEpisodeStreams(baseUrl, episodeId): Promise<EpisodeStreamData | null> {
    const res = await fetchWithTimeout(
      `${baseUrl}/anime/episode/${encodeURIComponent(episodeId)}`,
      { timeoutMs: 10000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: SankaEpisodeData };
    const d = json.data;
    if (!d) return null;

    // Collect up to 3 servers per quality (1080p, 720p, 480p, 360p) and resolve in parallel
    const refs: Array<{ quality: string; serverName: string; serverId: string }> = [];
    for (const q of d.server?.qualities || []) {
      const quality = (q.title || "").trim();
      const servers = (q.serverList || []).slice(0, 3);
      for (const srv of servers) {
        if (srv.serverId && srv.title) {
          refs.push({
            quality,
            serverName: srv.title.trim(),
            serverId: srv.serverId,
          });
        }
      }
    }

    const settled = await Promise.allSettled(
      refs.map(async (ref, idx): Promise<VideoMirror | null> => {
        const srvRes = await fetchWithTimeout(
          `${baseUrl}/anime/server/${encodeURIComponent(ref.serverId)}`,
          { timeoutMs: 6000, headers: { Accept: "application/json" } }
        );
        if (!srvRes.ok) return null;
        const srvJson = (await srvRes.json()) as { data?: { url?: string } };
        const url = (srvJson.data?.url || "").trim();
        if (!url || !url.startsWith("http")) return null;
        const resolved = await resolveDirectStreamFromEmbed(url);
        return {
          id: `sanka-${ref.quality}-${idx}`,
          label:
            resolved.type === "direct"
              ? `⚡ ${ref.serverName} (${ref.quality})`
              : `${ref.serverName} (${ref.quality})`,
          quality: ref.quality || undefined,
          url: resolved.url,
          type: resolved.type,
        };
      })
    );

    const mirrors: VideoMirror[] = settled
      .map((r) => (r.status === "fulfilled" ? r.value : null))
      .filter((m): m is VideoMirror => m !== null);

    if (d.defaultStreamingUrl && d.defaultStreamingUrl.startsWith("http")) {
      const resolvedDefault = await resolveDirectStreamFromEmbed(
        d.defaultStreamingUrl
      );
      mirrors.push({
        id: "sanka-default",
        label:
          resolvedDefault.type === "direct"
            ? "⚡ MangaFay Direct (HD)"
            : "Default Stream (480p)",
        quality: resolvedDefault.url.includes("720p")
          ? "720p"
          : resolvedDefault.url.includes("1080p")
          ? "1080p"
          : "480p",
        url: resolvedDefault.url,
        type: resolvedDefault.type,
      });
    }

    const cleanMirrors = dedupeMirrors(mirrors);
    if (cleanMirrors.length === 0) return null;

    return {
      sourceId: "sankanime-anime",
      episodeId,
      title: (d.title || "Episode").replace(/\s*Subtitle Indonesia$/i, "").trim(),
      animeId: d.animeId || undefined,
      mirrors: cleanMirrors,
      prevEpisodeId: d.prevEpisode?.episodeId || undefined,
      nextEpisodeId: d.nextEpisode?.episodeId || undefined,
    };
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const res = await fetchWithTimeout(`${baseUrl}/anime/ongoing-anime?page=1`, {
        timeoutMs: 6000,
        headers: { Accept: "application/json" },
      });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "sankanime-anime",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke Sankanime Anime API" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "sankanime-anime",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

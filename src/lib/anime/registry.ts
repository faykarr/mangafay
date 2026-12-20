import {
  getAnimeSourceConfig,
  listAnimeSourceConfigs,
  type AnimeSourceConfig,
} from "@/lib/db/anime-repositories";
import { sankanimeAnimeProvider } from "./providers/sankanime-anime";
import { otakudesuProvider } from "./providers/otakudesu";
import { anoboyProvider } from "./providers/anoboy";
import { samehadakuProvider } from "./providers/samehadaku";
import type {
  AnimeDetail,
  AnimeExploreMode,
  AnimeSourceProvider,
  AnimeSummary,
  EpisodeStreamData,
  ScheduleDay,
} from "./types";
import type { HealthCheckResult } from "@/lib/sources/types";
import type { SourceStatusSummary } from "@/lib/sources/registry";

const ANIME_PROVIDER_MAP: Record<string, AnimeSourceProvider> = {
  "sankanime-anime": sankanimeAnimeProvider,
  otakudesu: otakudesuProvider,
  anoboy: anoboyProvider,
  samehadaku: samehadakuProvider,
};

export interface AggregatedAnimeResponse {
  items: AnimeSummary[];
  sources: SourceStatusSummary[];
}

async function getActiveAnimeSources(
  sourceFilter?: string
): Promise<Array<{ config: AnimeSourceConfig; provider: AnimeSourceProvider }>> {
  const configs = (await listAnimeSourceConfigs()).filter((cfg) => cfg.enabled);
  const filtered =
    sourceFilter && sourceFilter !== "all"
      ? configs.filter((c) => c.id === sourceFilter)
      : configs;

  return filtered
    .map((config) => {
      const provider = ANIME_PROVIDER_MAP[config.id];
      return provider ? { config, provider } : null;
    })
    .filter(
      (entry): entry is { config: AnimeSourceConfig; provider: AnimeSourceProvider } =>
        entry !== null
    );
}

export async function exploreAnime(options: {
  mode?: AnimeExploreMode;
  sourceId?: string;
  page?: number;
}): Promise<AggregatedAnimeResponse> {
  const mode = options.mode ?? "ongoing";
  const page = options.page ?? 1;
  const active = await getActiveAnimeSources(options.sourceId);

  const settled = await Promise.allSettled(
    active.map(async ({ config, provider }) => {
      const list =
        mode === "latest"
          ? await provider.getLatest(config.baseUrl, page)
          : mode === "popular"
          ? await provider.getPopular(config.baseUrl, page)
          : await provider.getOngoing(config.baseUrl, page);
      return { config, list };
    })
  );

  const items: AnimeSummary[] = [];
  const sources: SourceStatusSummary[] = [];

  settled.forEach((result, idx) => {
    const { config } = active[idx];
    if (result.status === "fulfilled") {
      const enriched = result.value.list.map((a) => ({
        ...a,
        sourceName: config.name,
      }));
      items.push(...enriched);
      sources.push({
        sourceId: config.id,
        sourceName: config.name,
        count: enriched.length,
        ok: true,
      });
    } else {
      sources.push({
        sourceId: config.id,
        sourceName: config.name,
        count: 0,
        ok: false,
        error:
          result.reason instanceof Error
            ? result.reason.message
            : "Sumber anime tidak merespons",
      });
    }
  });

  return { items, sources };
}

export async function searchAllAnimeSources(options: {
  query: string;
  sourceId?: string;
  page?: number;
}): Promise<AggregatedAnimeResponse> {
  const query = options.query.trim();
  if (!query) return { items: [], sources: [] };

  const page = options.page ?? 1;
  const active = await getActiveAnimeSources(options.sourceId);

  const settled = await Promise.allSettled(
    active.map(async ({ config, provider }) => {
      const list = await provider.search(config.baseUrl, query, page);
      return { config, list };
    })
  );

  const items: AnimeSummary[] = [];
  const sources: SourceStatusSummary[] = [];

  settled.forEach((result, idx) => {
    const { config } = active[idx];
    if (result.status === "fulfilled") {
      const enriched = result.value.list.map((a) => ({
        ...a,
        sourceName: config.name,
      }));
      items.push(...enriched);
      sources.push({
        sourceId: config.id,
        sourceName: config.name,
        count: enriched.length,
        ok: true,
      });
    } else {
      sources.push({
        sourceId: config.id,
        sourceName: config.name,
        count: 0,
        ok: false,
        error:
          result.reason instanceof Error
            ? result.reason.message
            : "Pencarian anime gagal",
      });
    }
  });

  return { items, sources };
}

export async function getWeeklyAnimeSchedule(): Promise<ScheduleDay[]> {
  const active = await getActiveAnimeSources();
  for (const { config, provider } of active) {
    if (!provider.getSchedule) continue;
    try {
      const days = await provider.getSchedule(config.baseUrl);
      if (days.length > 0) return days;
    } catch {
      // try next provider
    }
  }
  return [];
}

export async function fetchAnimeDetail(
  sourceId: string,
  animeId: string
): Promise<AnimeDetail | null> {
  const config = await getAnimeSourceConfig(sourceId);
  const provider = ANIME_PROVIDER_MAP[sourceId];
  if (!config || !provider) return null;
  const detail = await provider.getAnimeDetail(config.baseUrl, animeId);
  if (!detail) return null;
  return { ...detail, sourceName: config.name };
}

export async function fetchEpisodeStreams(
  sourceId: string,
  episodeId: string
): Promise<EpisodeStreamData | null> {
  const config = await getAnimeSourceConfig(sourceId);
  const provider = ANIME_PROVIDER_MAP[sourceId];
  if (!config || !provider) return null;
  return provider.getEpisodeStreams(config.baseUrl, episodeId);
}

export async function testAnimeSourceHealth(
  sourceId: string
): Promise<HealthCheckResult> {
  const config = await getAnimeSourceConfig(sourceId);
  const provider = ANIME_PROVIDER_MAP[sourceId];
  if (!config || !provider) {
    return {
      sourceId,
      ok: false,
      latencyMs: 0,
      message: "Provider anime tidak ditemukan",
    };
  }
  return provider.healthCheck(config.baseUrl);
}

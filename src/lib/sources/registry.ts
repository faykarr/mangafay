import { getSourceConfig, listSourceConfigs, type SourceConfig } from "@/lib/db/repositories";
import { sankanimeComicProvider } from "./providers/sankanime-comic";
import { mangaDexProvider } from "./providers/mangadex";
import { komikuProvider } from "./providers/komiku";
import { komikIndoProvider } from "./providers/komikindo";
import { marvelComicsProvider } from "./providers/marvel-comics";
import type {
  ChapterPages,
  ComicDetail,
  ComicSummary,
  ExploreCategoryFilter,
  HealthCheckResult,
  SourceProvider,
} from "./types";

const PROVIDER_MAP: Record<string, SourceProvider> = {
  sankanime: sankanimeComicProvider,
  komikindo: komikIndoProvider,
  komiku: komikuProvider,
  "marvel-comics": marvelComicsProvider,
  mangadex: mangaDexProvider,
};

export interface SourceStatusSummary {
  sourceId: string;
  sourceName: string;
  count: number;
  ok: boolean;
  error?: string;
}

export interface AggregatedComicsResponse {
  items: ComicSummary[];
  sources: SourceStatusSummary[];
}

export function getProviderImplementation(sourceId: string): SourceProvider | null {
  return PROVIDER_MAP[sourceId] ?? null;
}

async function getActiveSources(
  sourceFilter?: string
): Promise<Array<{ config: SourceConfig; provider: SourceProvider }>> {
  const configs = (await listSourceConfigs()).filter((cfg) => cfg.enabled);
  const filtered = sourceFilter && sourceFilter !== "all"
    ? configs.filter((c) => c.id === sourceFilter)
    : configs;

  return filtered
    .map((config) => {
      const provider = PROVIDER_MAP[config.id];
      return provider ? { config, provider } : null;
    })
    .filter((entry): entry is { config: SourceConfig; provider: SourceProvider } => entry !== null);
}

export async function exploreComics(options: {
  mode?: "popular" | "latest";
  category?: ExploreCategoryFilter;
  sourceId?: string;
  page?: number;
}): Promise<AggregatedComicsResponse> {
  const mode = options.mode ?? "popular";
  const category = options.category ?? "all";
  const page = options.page ?? 1;
  const active = await getActiveSources(options.sourceId);

  const settled = await Promise.allSettled(
    active.map(async ({ config, provider }) => {
      const list =
        mode === "latest"
          ? await provider.getLatest(config.baseUrl, page, category)
          : await provider.getPopular(config.baseUrl, page, category);
      return { config, list };
    })
  );

  const items: ComicSummary[] = [];
  const sources: SourceStatusSummary[] = [];

  settled.forEach((result, idx) => {
    const { config } = active[idx];
    if (result.status === "fulfilled") {
      const enriched = result.value.list.map((c) => ({
        ...c,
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
        error: result.reason instanceof Error ? result.reason.message : "Sumber tidak merespons",
      });
    }
  });

  // Prioritize Indonesian language first
  items.sort((a, b) => {
    const aId = a.language.toUpperCase() === "ID" ? 0 : 1;
    const bId = b.language.toUpperCase() === "ID" ? 0 : 1;
    return aId - bId;
  });

  return { items, sources };
}

export async function searchAllSources(options: {
  query: string;
  category?: ExploreCategoryFilter;
  sourceId?: string;
  page?: number;
}): Promise<AggregatedComicsResponse> {
  const query = options.query.trim();
  if (!query) return { items: [], sources: [] };

  const category = options.category ?? "all";
  const page = options.page ?? 1;
  const active = await getActiveSources(options.sourceId);

  const settled = await Promise.allSettled(
    active.map(async ({ config, provider }) => {
      const list = await provider.search(config.baseUrl, query, page, category);
      return { config, list };
    })
  );

  const items: ComicSummary[] = [];
  const sources: SourceStatusSummary[] = [];

  settled.forEach((result, idx) => {
    const { config } = active[idx];
    if (result.status === "fulfilled") {
      const enriched = result.value.list.map((c) => ({
        ...c,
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
        error: result.reason instanceof Error ? result.reason.message : "Pencarian gagal",
      });
    }
  });

  items.sort((a, b) => {
    const aId = a.language.toUpperCase() === "ID" ? 0 : 1;
    const bId = b.language.toUpperCase() === "ID" ? 0 : 1;
    return aId - bId;
  });

  return { items, sources };
}

export async function fetchComicDetail(
  sourceId: string,
  comicId: string
): Promise<ComicDetail | null> {
  const config = await getSourceConfig(sourceId);
  const provider = PROVIDER_MAP[sourceId];
  if (!config || !provider) return null;
  const detail = await provider.getComicDetail(config.baseUrl, comicId);
  if (!detail) return null;
  return { ...detail, sourceName: config.name };
}

export async function fetchChapterPages(
  sourceId: string,
  chapterId: string
): Promise<ChapterPages | null> {
  const config = await getSourceConfig(sourceId);
  const provider = PROVIDER_MAP[sourceId];
  if (!config || !provider) return null;
  return provider.getChapterPages(config.baseUrl, chapterId);
}

export async function testSourceHealth(sourceId: string): Promise<HealthCheckResult> {
  const config = await getSourceConfig(sourceId);
  const provider = PROVIDER_MAP[sourceId];
  if (!config || !provider) {
    return {
      sourceId,
      ok: false,
      latencyMs: 0,
      message: "Provider tidak ditemukan",
    };
  }
  return provider.healthCheck(config.baseUrl);
}

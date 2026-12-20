import { fetchWithTimeout } from "../http";
import { buildProxyImageUrl } from "../proxy-url";
import type {
  ChapterItem,
  ChapterPages,
  ComicCategory,
  ComicDetail,
  ComicSummary,
  ExploreCategoryFilter,
  HealthCheckResult,
  SourceProvider,
} from "../types";

interface MangaDexRelationship {
  id: string;
  type: string;
  attributes?: {
    fileName?: string;
    name?: string;
  };
}

interface MangaDexManga {
  id: string;
  attributes: {
    title: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    originalLanguage?: string;
    status?: string;
    lastChapter?: string | null;
    tags?: Array<{
      attributes?: {
        name?: Record<string, string>;
      };
    }>;
  };
  relationships: MangaDexRelationship[];
}

interface MangaDexChapter {
  id: string;
  attributes: {
    title?: string | null;
    chapter?: string | null;
    translatedLanguage?: string;
    publishAt?: string;
    pages?: number;
  };
  relationships: MangaDexRelationship[];
}

function pickLocalizedText(map?: Record<string, string>): string {
  if (!map) return "";
  return (
    map.id ||
    map.en ||
    map["ja-ro"] ||
    Object.values(map).find((v) => Boolean(v)) ||
    ""
  );
}

function inferCategory(originalLanguage?: string, title?: string): ComicCategory {
  const lower = (title || "").toLowerCase();
  if (
    lower.includes("spider-man") ||
    lower.includes("deadpool") ||
    lower.includes("marvel") ||
    lower.includes("avengers") ||
    lower.includes("wolverine") ||
    lower.includes("iron man")
  ) {
    return "marvel";
  }
  if (originalLanguage === "ko") return "manhwa";
  if (originalLanguage === "zh" || originalLanguage === "zh-hk") return "manhua";
  return "manga";
}

function mapMangaDexItem(item: MangaDexManga): ComicSummary {
  const title = pickLocalizedText(item.attributes.title) || "Tanpa Judul";
  const coverRel = item.relationships.find((r) => r.type === "cover_art");
  const fileName = coverRel?.attributes?.fileName;
  const rawCoverUrl = fileName
    ? `https://uploads.mangadex.org/covers/${item.id}/${fileName}.512.jpg`
    : "";

  return {
    id: item.id,
    sourceId: "mangadex",
    sourceName: "MangaDex (Sub Indo)",
    title,
    rawCoverUrl,
    coverUrl: buildProxyImageUrl(rawCoverUrl, "https://mangadex.org"),
    category: inferCategory(item.attributes.originalLanguage, title),
    language: "ID",
    latestChapter: item.attributes.lastChapter
      ? `Ch. ${item.attributes.lastChapter}`
      : undefined,
    status: item.attributes.status,
    description: pickLocalizedText(item.attributes.description),
  };
}

async function queryMangaDex(
  baseUrl: string,
  params: URLSearchParams
): Promise<ComicSummary[]> {
  params.append("includes[]", "cover_art");
  params.append("contentRating[]", "safe");
  params.append("contentRating[]", "suggestive");

  const res = await fetchWithTimeout(`${baseUrl}/manga?${params.toString()}`, {
    timeoutMs: 9000,
  });
  if (!res.ok) {
    throw new Error(`MangaDex HTTP ${res.status}`);
  }
  const json = (await res.json()) as { data?: MangaDexManga[] };
  return (json.data || []).map(mapMangaDexItem);
}

export const mangaDexProvider: SourceProvider = {
  id: "mangadex",

  async getPopular(baseUrl, page = 1, category = "all") {
    const limit = 20;
    const offset = Math.max(0, page - 1) * limit;
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
      "order[followedCount]": "desc",
    });
    params.append("availableTranslatedLanguage[]", "id");

    if (category === "manga") {
      params.append("originalLanguage[]", "ja");
    } else if (category === "manhwa") {
      params.append("originalLanguage[]", "ko");
    } else if (category === "marvel") {
      params.set("title", "Spider-Man");
    }

    return queryMangaDex(baseUrl, params);
  },

  async getLatest(baseUrl, page = 1, category = "all") {
    const limit = 20;
    const offset = Math.max(0, page - 1) * limit;
    const params = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
      "order[latestUploadedChapter]": "desc",
    });
    params.append("availableTranslatedLanguage[]", "id");

    if (category === "manga") {
      params.append("originalLanguage[]", "ja");
    } else if (category === "manhwa") {
      params.append("originalLanguage[]", "ko");
    } else if (category === "marvel") {
      params.set("title", "Marvel");
    }

    return queryMangaDex(baseUrl, params);
  },

  async search(baseUrl, query, page = 1, category = "all") {
    const limit = 20;
    const offset = Math.max(0, page - 1) * limit;
    const params = new URLSearchParams({
      title: query,
      limit: String(limit),
      offset: String(offset),
      "order[relevance]": "desc",
    });
    params.append("availableTranslatedLanguage[]", "id");

    if (category === "manga") {
      params.append("originalLanguage[]", "ja");
    } else if (category === "manhwa") {
      params.append("originalLanguage[]", "ko");
    }

    return queryMangaDex(baseUrl, params);
  },

  async getComicDetail(baseUrl, comicId): Promise<ComicDetail | null> {
    const mangaRes = await fetchWithTimeout(
      `${baseUrl}/manga/${encodeURIComponent(comicId)}?includes[]=cover_art&includes[]=author`,
      { timeoutMs: 9000 }
    );
    if (!mangaRes.ok) return null;
    const mangaJson = (await mangaRes.json()) as { data?: MangaDexManga };
    if (!mangaJson.data) return null;

    const summary = mapMangaDexItem(mangaJson.data);
    const authorRel = mangaJson.data.relationships.find((r) => r.type === "author");
    const genres = (mangaJson.data.attributes.tags || [])
      .map((t) => pickLocalizedText(t.attributes?.name))
      .filter(Boolean)
      .slice(0, 10);

    // Fetch Indonesian chapters first
    const feedParams = new URLSearchParams({
      limit: "100",
      "order[chapter]": "desc",
    });
    feedParams.append("translatedLanguage[]", "id");
    feedParams.append("includes[]", "scanlation_group");

    const feedRes = await fetchWithTimeout(
      `${baseUrl}/manga/${encodeURIComponent(comicId)}/feed?${feedParams.toString()}`,
      { timeoutMs: 9000 }
    );
    let chaptersRaw: MangaDexChapter[] = [];
    if (feedRes.ok) {
      const feedJson = (await feedRes.json()) as { data?: MangaDexChapter[] };
      chaptersRaw = (feedJson.data || []).filter((c) => (c.attributes.pages ?? 1) > 0);
    }

    // Fallback to English if no Indonesian chapters exist
    if (chaptersRaw.length === 0) {
      const enParams = new URLSearchParams({
        limit: "100",
        "order[chapter]": "desc",
      });
      enParams.append("translatedLanguage[]", "en");
      enParams.append("includes[]", "scanlation_group");
      const enRes = await fetchWithTimeout(
        `${baseUrl}/manga/${encodeURIComponent(comicId)}/feed?${enParams.toString()}`,
        { timeoutMs: 9000 }
      );
      if (enRes.ok) {
        const enJson = (await enRes.json()) as { data?: MangaDexChapter[] };
        chaptersRaw = (enJson.data || []).filter((c) => (c.attributes.pages ?? 1) > 0);
      }
    }

    const chapters: ChapterItem[] = chaptersRaw.map((ch) => {
      const group = ch.relationships.find((r) => r.type === "scanlation_group");
      const num = ch.attributes.chapter || "0";
      const chTitle = ch.attributes.title
        ? `Chapter ${num} — ${ch.attributes.title}`
        : `Chapter ${num}`;
      return {
        id: ch.id,
        title: chTitle,
        chapterNumber: num,
        language: (ch.attributes.translatedLanguage || "id").toUpperCase(),
        publishedAt: ch.attributes.publishAt,
        scanlationGroup: group?.attributes?.name,
      };
    });

    return {
      ...summary,
      author: authorRel?.attributes?.name,
      genres,
      chapters,
    };
  },

  async getChapterPages(baseUrl, chapterId): Promise<ChapterPages | null> {
    const res = await fetchWithTimeout(
      `${baseUrl}/at-home/server/${encodeURIComponent(chapterId)}`,
      { timeoutMs: 10000 }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      baseUrl?: string;
      chapter?: {
        hash?: string;
        data?: string[];
        dataSaver?: string[];
      };
    };

    const host = json.baseUrl;
    const hash = json.chapter?.hash;
    const files = json.chapter?.data || json.chapter?.dataSaver || [];
    if (!host || !hash || files.length === 0) return null;

    const qualityPath = json.chapter?.data?.length ? "data" : "data-saver";
    const pages = files.map((file) =>
      buildProxyImageUrl(`${host}/${qualityPath}/${hash}/${file}`, "https://mangadex.org")
    );

    return {
      sourceId: "mangadex",
      chapterId,
      title: `Chapter`,
      pages,
      referer: "https://mangadex.org",
    };
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const res = await fetchWithTimeout(`${baseUrl}/ping`, { timeoutMs: 6000 });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "mangadex",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke MangaDex API" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "mangadex",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

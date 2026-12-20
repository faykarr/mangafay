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

interface SankaComicItem {
  title?: string;
  slug?: string;
  cover?: string;
  chapter?: string;
  type?: string;
  rating?: string;
}

interface SankaComicDetailPayload {
  title?: string;
  cover?: string;
  status?: string;
  type?: string;
  author?: string;
  synopsis?: string;
  genres?: Array<string | { title?: string; name?: string }>;
  chapters?: Array<{
    title?: string;
    slug?: string;
    date?: string;
  }>;
}

function normalizeCategory(type?: string): ComicCategory {
  const lower = (type || "").toLowerCase();
  if (lower.includes("manhwa")) return "manhwa";
  if (lower.includes("manhua")) return "manhua";
  return "manga";
}

function mapComicItem(item: SankaComicItem): ComicSummary | null {
  if (!item.slug || !item.title) return null;
  const rawCoverUrl = item.cover || "";
  return {
    id: item.slug,
    sourceId: "sankanime",
    sourceName: "Sankanime (Sub Indo)",
    title: item.title.trim(),
    rawCoverUrl,
    coverUrl: rawCoverUrl
      ? buildProxyImageUrl(rawCoverUrl, "https://bacakomik.my")
      : "",
    category: normalizeCategory(item.type),
    language: "ID",
    latestChapter: item.chapter || undefined,
  };
}

function extractChapterNumber(slug: string, title?: string): string {
  const fromTitle = (title || "").match(/(?:chapter|ch\.?)\s*([\d.]+)/i)?.[1];
  if (fromTitle) return fromTitle;
  const fromSlug = slug.match(/chapter-([\d.-]+)/i)?.[1];
  if (fromSlug) return fromSlug.replace(/-/g, ".");
  return slug;
}

export const sankanimeComicProvider: SourceProvider = {
  id: "sankanime",

  async getPopular(baseUrl, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    // /populer returns a static top-30 list; paginate through /latest for page >= 2 so "Muat Lebih Banyak" never stalls
    const endpoint =
      page <= 1
        ? `${baseUrl}/comic/bacakomik/populer?page=1`
        : `${baseUrl}/comic/bacakomik/latest?page=${page - 1}`;
    const res = await fetchWithTimeout(endpoint, {
      timeoutMs: 9000,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Sankanime Comic HTTP ${res.status}`);
    const json = (await res.json()) as { komikList?: SankaComicItem[] };
    const mapped = (json.komikList || [])
      .map(mapComicItem)
      .filter((x): x is ComicSummary => x !== null);
    if (category === "all") return mapped;
    return mapped.filter((c) => c.category === category);
  },

  async getLatest(baseUrl, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    const res = await fetchWithTimeout(
      `${baseUrl}/comic/bacakomik/latest?page=${page}`,
      { timeoutMs: 9000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`Sankanime Comic HTTP ${res.status}`);
    const json = (await res.json()) as { komikList?: SankaComicItem[] };
    const mapped = (json.komikList || [])
      .map(mapComicItem)
      .filter((x): x is ComicSummary => x !== null);
    if (category === "all") return mapped;
    return mapped.filter((c) => c.category === category);
  },

  async search(baseUrl, query, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    const res = await fetchWithTimeout(
      `${baseUrl}/comic/bacakomik/search/${encodeURIComponent(query)}?page=${page}`,
      { timeoutMs: 9000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`Sankanime Comic Search HTTP ${res.status}`);
    const json = (await res.json()) as { komikList?: SankaComicItem[] };
    const mapped = (json.komikList || [])
      .map(mapComicItem)
      .filter((x): x is ComicSummary => x !== null);
    if (category === "all") return mapped;
    return mapped.filter((c) => c.category === category);
  },

  async getComicDetail(baseUrl, comicId): Promise<ComicDetail | null> {
    const res = await fetchWithTimeout(
      `${baseUrl}/comic/bacakomik/detail/${encodeURIComponent(comicId)}`,
      { timeoutMs: 10000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { detail?: SankaComicDetailPayload };
    const d = json.detail;
    if (!d || !d.title) return null;

    const rawCoverUrl = d.cover || "";
    const genres = (d.genres || [])
      .map((g) => (typeof g === "string" ? g : g.title || g.name || ""))
      .filter(Boolean);

    const chapters: ChapterItem[] = (d.chapters || [])
      .filter((c) => Boolean(c.slug))
      .map((c, idx) => {
        const slug = c.slug!;
        const num = extractChapterNumber(slug, c.title);
        const cleanTitle =
          c.title && c.title.trim().length > 0
            ? c.title.trim()
            : `Chapter ${num || idx + 1}`;
        return {
          id: slug,
          title: cleanTitle,
          chapterNumber: num || String(idx + 1),
          language: "ID",
          publishedAt: c.date || undefined,
        };
      });

    return {
      id: comicId,
      sourceId: "sankanime",
      sourceName: "Sankanime (Sub Indo)",
      title: d.title.trim(),
      rawCoverUrl,
      coverUrl: rawCoverUrl
        ? buildProxyImageUrl(rawCoverUrl, "https://bacakomik.my")
        : "",
      category: normalizeCategory(d.type),
      language: "ID",
      status: d.status,
      author: d.author,
      description: d.synopsis,
      genres,
      chapters,
    };
  },

  async getChapterPages(baseUrl, chapterId): Promise<ChapterPages | null> {
    const res = await fetchWithTimeout(
      `${baseUrl}/comic/bacakomik/chapter/${encodeURIComponent(chapterId)}`,
      { timeoutMs: 10000, headers: { Accept: "application/json" } }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { title?: string; images?: string[] };
    const rawImages = json.images || [];
    if (rawImages.length === 0) return null;

    const pages = rawImages
      .filter((url) => typeof url === "string" && url.startsWith("http"))
      .map((url) => buildProxyImageUrl(url, "https://bacakomik.my"));

    return {
      sourceId: "sankanime",
      chapterId,
      title: json.title || `Chapter`,
      pages,
      referer: "https://bacakomik.my",
    };
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const res = await fetchWithTimeout(`${baseUrl}/comic/bacakomik/latest?page=1`, {
        timeoutMs: 6000,
        headers: { Accept: "application/json" },
      });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "sankanime",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke Sankanime Comic API" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "sankanime",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

import * as cheerio from "cheerio";
import { decodeSlugId, encodeSlugId, fetchWithTimeout } from "../http";
import { buildProxyImageUrl } from "../proxy-url";
import type {
  ChapterItem,
  ChapterPages,
  ComicDetail,
  ComicSummary,
  ExploreCategoryFilter,
  HealthCheckResult,
  SourceProvider,
} from "../types";

function resolveUrl(baseUrl: string, href?: string): string {
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

export function parseMarvelListHtml(html: string, baseUrl: string): ComicSummary[] {
  const $ = cheerio.load(html);
  const items: ComicSummary[] = [];
  const seen = new Set<string>();

  $(".item figure, figure.clearfix, .items .item").each((_, el) => {
    const card = $(el);
    const linkEl = card.find("a[href*='/comic/']").first();
    const href = resolveUrl(baseUrl, linkEl.attr("href"));
    if (!href || seen.has(href)) return;

    const title =
      card.find("h3 a, figcaption h3").first().text().replace(/\s+/g, " ").trim() ||
      linkEl.attr("title")?.replace(/\s+Comic$/i, "").trim() ||
      "";
    if (!title || title.length < 2) return;

    seen.add(href);
    const imgEl = card.find("img").first();
    const rawImg =
      imgEl.attr("data-original") ||
      imgEl.attr("data-src") ||
      imgEl.attr("src") ||
      "";
    const rawCoverUrl = rawImg.startsWith("data:") ? "" : resolveUrl(baseUrl, rawImg);
    const latestChapter = card
      .find(".chapter a, ul li a")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();

    items.push({
      id: encodeSlugId(href),
      sourceId: "marvel-comics",
      sourceName: "Komik Marvel & Barat",
      title: title.replace(/\s+Comic$/i, "").trim(),
      rawCoverUrl,
      coverUrl: rawCoverUrl ? buildProxyImageUrl(rawCoverUrl, baseUrl) : "",
      category: "marvel",
      language: "EN",
      latestChapter: latestChapter || undefined,
    });
  });

  return items;
}

export function parseMarvelDetailHtml(
  html: string,
  baseUrl: string,
  comicUrl: string
): ComicDetail | null {
  const $ = cheerio.load(html);
  const title = $("h1.title-detail, h1")
    .first()
    .text()
    .replace(/\s+Comic$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) return null;

  const imgEl = $(".col-image img, .detail-info img").first();
  const rawImg =
    imgEl.attr("data-original") ||
    imgEl.attr("data-src") ||
    imgEl.attr("src") ||
    "";
  const rawCoverUrl = rawImg.startsWith("data:") ? "" : resolveUrl(baseUrl, rawImg);

  const description = $(".detail-content p, .summary p")
    .first()
    .text()
    .replace(/\s+/g, " ")
    .trim();

  const genres = $(".kind a, .genres a")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean)
    .slice(0, 8);

  let author: string | undefined;
  let status: string | undefined;
  $(".list-info li").each((_, li) => {
    const label = $(li).find(".name").text().toLowerCase();
    const val = $(li).find(".col-xs-8, p").last().text().trim();
    if (label.includes("author")) author = val;
    if (label.includes("status")) status = val;
  });

  const chapters: ChapterItem[] = [];
  const seen = new Set<string>();

  $(".list-chapter nav ul li a, #nt_listchapter ul li a, .chapter a").each((_, el) => {
    const link = $(el);
    const href = resolveUrl(baseUrl, link.attr("href"));
    const chTitle = link.text().replace(/\s+/g, " ").trim();
    if (!href || !chTitle || seen.has(href)) return;
    seen.add(href);

    const numMatch = chTitle.match(/(?:issue|ch\.?|#)\s*#?([\d.]+)/i) || chTitle.match(/(\d+(?:\.\d+)?)/);
    chapters.push({
      id: encodeSlugId(href),
      title: chTitle,
      chapterNumber: numMatch ? numMatch[1] : String(chapters.length + 1),
      language: "EN",
    });
  });

  return {
    id: encodeSlugId(comicUrl),
    sourceId: "marvel-comics",
    sourceName: "Komik Marvel & Barat",
    title,
    rawCoverUrl,
    coverUrl: rawCoverUrl ? buildProxyImageUrl(rawCoverUrl, baseUrl) : "",
    category: "marvel",
    language: "EN",
    description: description || "Komik Marvel & Barat bebas iklan.",
    author,
    status,
    genres: genres.length ? genres : ["Marvel", "Superhero"],
    chapters,
  };
}

export function parseMarvelChapterPagesHtml(
  html: string,
  baseUrl: string,
  chapterId: string
): ChapterPages | null {
  const $ = cheerio.load(html);
  const title = $("h1.txt-primary, h1").first().text().replace(/\s+/g, " ").trim() || "Issue";
  const pages: string[] = [];
  const seen = new Set<string>();

  $(".page-chapter img, .reading-detail img").each((_, el) => {
    const raw =
      $(el).attr("data-original") ||
      $(el).attr("data-src") ||
      $(el).attr("src") ||
      "";
    if (!raw || raw.startsWith("data:")) return;
    const resolved = resolveUrl(baseUrl, raw);
    const lower = resolved.toLowerCase();
    if (
      resolved &&
      !seen.has(resolved) &&
      !lower.includes("logo") &&
      !lower.includes("avatar") &&
      !lower.includes("banner")
    ) {
      seen.add(resolved);
      pages.push(buildProxyImageUrl(resolved, baseUrl));
    }
  });

  if (pages.length === 0) return null;
  return {
    sourceId: "marvel-comics",
    chapterId,
    title,
    pages,
    referer: baseUrl,
  };
}

export const marvelComicsProvider: SourceProvider = {
  id: "marvel-comics",

  async getPopular(baseUrl, _page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "manga" || category === "manhwa") return [];
    const url = `${baseUrl}/search-comic?keyword=Marvel`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Marvel Source HTTP ${res.status}`);
    const html = await res.text();
    return parseMarvelListHtml(html, baseUrl).slice(0, 20);
  },

  async getLatest(baseUrl, _page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "manga" || category === "manhwa") return [];
    const url = `${baseUrl}/search-comic?keyword=Spider-Man`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Marvel Source HTTP ${res.status}`);
    const html = await res.text();
    return parseMarvelListHtml(html, baseUrl).slice(0, 20);
  },

  async search(baseUrl, query, _page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "manga" || category === "manhwa") return [];
    const url = `${baseUrl}/search-comic?keyword=${encodeURIComponent(query)}`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Marvel Search HTTP ${res.status}`);
    const html = await res.text();
    return parseMarvelListHtml(html, baseUrl).slice(0, 20);
  },

  async getComicDetail(baseUrl, comicId) {
    const comicUrl = decodeSlugId(comicId);
    const res = await fetchWithTimeout(comicUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();
    return parseMarvelDetailHtml(html, baseUrl, comicUrl);
  },

  async getChapterPages(baseUrl, chapterId) {
    const baseChapterUrl = decodeSlugId(chapterId).replace(/\/+$/, "");
    // XoxoComic supports /all to load every page of an issue at once
    const allPagesUrl = baseChapterUrl.endsWith("/all")
      ? baseChapterUrl
      : `${baseChapterUrl}/all`;
    let res = await fetchWithTimeout(allPagesUrl, { timeoutMs: 12000 }).catch(() => null);
    if (!res || !res.ok) {
      res = await fetchWithTimeout(baseChapterUrl, { timeoutMs: 12000 });
    }
    if (!res.ok) return null;
    const html = await res.text();
    return parseMarvelChapterPagesHtml(html, baseUrl, chapterId);
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const res = await fetchWithTimeout(`${baseUrl}/search-comic?keyword=Marvel`, {
        timeoutMs: 6000,
      });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "marvel-comics",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke XoxoComic (Marvel)" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "marvel-comics",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

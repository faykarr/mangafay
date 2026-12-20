import * as cheerio from "cheerio";
import { decodeSlugId, encodeSlugId, fetchWithTimeout } from "../http";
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

function resolveUrl(baseUrl: string, href?: string): string {
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

function parseCategory(text: string): ComicCategory {
  const lower = text.toLowerCase();
  if (lower.includes("manhwa")) return "manhwa";
  if (lower.includes("manhua")) return "manhua";
  return "manga";
}

export function parseKomikIndoListHtml(html: string, baseUrl: string): ComicSummary[] {
  const $ = cheerio.load(html);
  const items: ComicSummary[] = [];
  const seen = new Set<string>();

  $(".animepost").each((_, el) => {
    const card = $(el);
    const linkEl = card.find("a[href*='/komik/']").first();
    const href = resolveUrl(baseUrl, linkEl.attr("href"));
    if (!href || seen.has(href)) return;

    const title =
      card.find(".tt h4").first().text().replace(/\s+/g, " ").trim() ||
      linkEl.attr("title")?.replace(/^Komik\s+/i, "").trim() ||
      "";
    if (!title) return;

    seen.add(href);
    const imgEl = card.find("img").first();
    const rawCoverUrl = resolveUrl(
      baseUrl,
      imgEl.attr("data-src") || imgEl.attr("src") || ""
    );

    const typeFlag =
      card.find(".typeflag").attr("class") ||
      card.find(".typeflag").text() ||
      "";
    const latestChapter = card
      .find(".lsch a, .adds .lsch")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();

    items.push({
      id: encodeSlugId(href),
      sourceId: "komikindo",
      sourceName: "KomikIndo (Sub Indo)",
      title,
      rawCoverUrl,
      coverUrl: buildProxyImageUrl(rawCoverUrl, baseUrl),
      category: parseCategory(typeFlag),
      language: "ID",
      latestChapter: latestChapter || undefined,
    });
  });

  return items;
}

export function parseKomikIndoDetailHtml(
  html: string,
  baseUrl: string,
  comicUrl: string
): ComicDetail | null {
  const $ = cheerio.load(html);
  const title = $("h1.entry-title, h1")
    .first()
    .text()
    .replace(/^Komik\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) return null;

  const imgEl = $(".thumb img").first();
  const rawCoverUrl = resolveUrl(
    baseUrl,
    imgEl.attr("data-src") || imgEl.attr("src") || ""
  );
  const description = $(".entry-content.entry-content-single p, .desc p")
    .first()
    .text()
    .trim();

  const genres = $(".genre-info a")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);

  let category: ComicCategory = "manga";
  let author: string | undefined;
  let status: string | undefined;

  $(".spe span").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    const lower = text.toLowerCase();
    if (lower.includes("jenis komik:")) {
      category = parseCategory(text);
    } else if (lower.includes("pengarang:")) {
      author = text.replace(/pengarang:\s*/i, "").trim();
    } else if (lower.includes("status:")) {
      status = text.replace(/status:\s*/i, "").trim();
    }
  });

  const chapters: ChapterItem[] = [];
  const seen = new Set<string>();
  $("#chapter_list ul li").each((_, li) => {
    const link = $(li).find(".lchx a").first();
    const href = resolveUrl(baseUrl, link.attr("href"));
    const chTitle = link.text().replace(/\s+/g, " ").trim();
    if (!href || !chTitle || seen.has(href)) return;
    seen.add(href);

    const numMatch = chTitle.match(/chapter\s*([\d.]+)/i);
    const publishedAt = $(li).find(".dt a, .dt").first().text().trim() || undefined;

    chapters.push({
      id: encodeSlugId(href),
      title: chTitle,
      chapterNumber: numMatch ? numMatch[1] : String(chapters.length + 1),
      language: "ID",
      publishedAt,
    });
  });

  return {
    id: encodeSlugId(comicUrl),
    sourceId: "komikindo",
    sourceName: "KomikIndo (Sub Indo)",
    title,
    rawCoverUrl,
    coverUrl: buildProxyImageUrl(rawCoverUrl, baseUrl),
    category,
    language: "ID",
    description,
    author,
    status,
    genres,
    chapters,
  };
}

export function parseKomikIndoChapterPagesHtml(
  html: string,
  baseUrl: string,
  chapterId: string
): ChapterPages | null {
  const $ = cheerio.load(html);
  const title = $("h1.entry-title, h1").first().text().replace(/\s+/g, " ").trim() || "Chapter";
  const pages: string[] = [];

  $("#chimg-auh img, .img-landmine img, #readerarea img").each((_, el) => {
    const src = $(el).attr("data-src") || $(el).attr("src") || "";
    const resolved = resolveUrl(baseUrl, src);
    if (resolved && !resolved.includes("logo") && !resolved.includes("banner")) {
      pages.push(buildProxyImageUrl(resolved, baseUrl));
    }
  });

  if (pages.length === 0) return null;
  return {
    sourceId: "komikindo",
    chapterId,
    title,
    pages,
    referer: baseUrl,
  };
}

export const komikIndoProvider: SourceProvider = {
  id: "komikindo",

  async getPopular(baseUrl, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    const params = new URLSearchParams({ order: "popular" });
    if (category === "manga") params.set("type", "Manga");
    if (category === "manhwa") params.set("type", "Manhwa");
    const pagePath = page > 1 ? `page/${page}/` : "";
    const url = `${baseUrl}/daftar-manga/${pagePath}?${params.toString()}`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`KomikIndo HTTP ${res.status}`);
    const html = await res.text();
    return parseKomikIndoListHtml(html, baseUrl);
  },

  async getLatest(baseUrl, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    const params = new URLSearchParams({ order: "update" });
    if (category === "manga") params.set("type", "Manga");
    if (category === "manhwa") params.set("type", "Manhwa");
    const pagePath = page > 1 ? `page/${page}/` : "";
    const url = `${baseUrl}/daftar-manga/${pagePath}?${params.toString()}`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`KomikIndo HTTP ${res.status}`);
    const html = await res.text();
    return parseKomikIndoListHtml(html, baseUrl);
  },

  async search(baseUrl, query, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    const pagePath = page > 1 ? `page/${page}/` : "";
    const url = `${baseUrl}/${pagePath}?s=${encodeURIComponent(query)}`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`KomikIndo Search HTTP ${res.status}`);
    const html = await res.text();
    const items = parseKomikIndoListHtml(html, baseUrl);
    if (category === "all") return items;
    return items.filter((c) => c.category === category);
  },

  async getComicDetail(baseUrl, comicId) {
    const comicUrl = decodeSlugId(comicId);
    const res = await fetchWithTimeout(comicUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();
    return parseKomikIndoDetailHtml(html, baseUrl, comicUrl);
  },

  async getChapterPages(baseUrl, chapterId) {
    const chapterUrl = decodeSlugId(chapterId);
    const res = await fetchWithTimeout(chapterUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();
    return parseKomikIndoChapterPagesHtml(html, baseUrl, chapterId);
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const res = await fetchWithTimeout(`${baseUrl}/daftar-manga/?order=popular`, {
        timeoutMs: 6000,
      });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "komikindo",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke KomikIndo" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "komikindo",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

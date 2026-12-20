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

function getKomikuApiBase(baseUrl: string): string {
  try {
    const parsed = new URL(baseUrl);
    if (parsed.hostname.startsWith("api.")) return parsed.origin;
    return `${parsed.protocol}//api.${parsed.hostname.replace(/^www\./, "")}`;
  } catch {
    return "https://api.komiku.org";
  }
}

function parseCategoryLabel(text: string): ComicCategory {
  const lower = text.toLowerCase();
  if (lower.includes("manhwa")) return "manhwa";
  if (lower.includes("manhua")) return "manhua";
  return "manga";
}

export function parseKomikuListHtml(html: string, baseUrl: string): ComicSummary[] {
  const $ = cheerio.load(html);
  const items: ComicSummary[] = [];
  const seen = new Set<string>();

  $(".bge").each((_, el) => {
    const card = $(el);
    const linkEl = card.find("a[href*='/manga/']").first();
    const href = resolveUrl(baseUrl, linkEl.attr("href"));
    if (!href || seen.has(href)) return;

    const title =
      card.find("h3").first().text().replace(/\s+/g, " ").trim() ||
      linkEl.attr("title")?.trim() ||
      linkEl.text().trim();
    if (!title) return;

    seen.add(href);
    const imgEl = card.find("img").first();
    const rawCoverUrl = resolveUrl(
      baseUrl,
      imgEl.attr("data-src") || imgEl.attr("src") || ""
    );
    const typeText = card.find(".tpe1_inf, .tipe").text().trim();
    const latestChapter = card
      .find(".new1 a")
      .last()
      .text()
      .replace(/Terbaru:\s*/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const description = card.find("p").first().text().trim();

    items.push({
      id: encodeSlugId(href),
      sourceId: "komiku",
      sourceName: "Komiku (Sub Indo)",
      title,
      rawCoverUrl,
      coverUrl: buildProxyImageUrl(rawCoverUrl, baseUrl),
      category: parseCategoryLabel(typeText),
      language: "ID",
      latestChapter: latestChapter || undefined,
      description: description || undefined,
    });
  });

  return items;
}

export function parseKomikuDetailHtml(
  html: string,
  baseUrl: string,
  comicUrl: string
): ComicDetail | null {
  const $ = cheerio.load(html);
  const title =
    $("#Judul h1").first().text().replace(/^Komik\s+/i, "").trim() ||
    $("h1").first().text().trim();
  if (!title) return null;

  const imgEl = $(".ims img, #Informasi img").first();
  const rawCoverUrl = resolveUrl(
    baseUrl,
    imgEl.attr("data-src") || imgEl.attr("src") || ""
  );
  const description = $(".desc, #Sinopsis p").first().text().trim();
  const genres = $(".genre li a, .genre a")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean);

  let category: ComicCategory = "manga";
  let author: string | undefined;
  let status: string | undefined;

  $(".inftable tr").each((_, tr) => {
    const label = $(tr).find("td").eq(0).text().toLowerCase().trim();
    const value = $(tr).find("td").eq(1).text().trim();
    if (label.includes("jenis")) category = parseCategoryLabel(value);
    if (label.includes("pengarang") || label.includes("author")) author = value;
    if (label.includes("status")) status = value;
  });

  const chapters: ChapterItem[] = [];
  $("#Daftar_Chapter tbody tr, #Daftar_Chapter tr").each((_, tr) => {
    const link = $(tr).find("td.judulseries a").first();
    const href = resolveUrl(baseUrl, link.attr("href"));
    const chTitle = link.text().replace(/\s+/g, " ").trim();
    if (!href || !chTitle) return;

    const numMatch = chTitle.match(/chapter\s*([\d.]+)/i);
    const publishedAt = $(tr).find("td.tanggalseries").text().trim() || undefined;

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
    sourceId: "komiku",
    sourceName: "Komiku (Sub Indo)",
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

export function parseKomikuChapterPagesHtml(
  html: string,
  baseUrl: string,
  chapterId: string
): ChapterPages | null {
  const $ = cheerio.load(html);
  const title = $("#Judul h1, h1").first().text().trim() || "Chapter";
  const pages: string[] = [];

  $("#Baca_Komik img, .ww img").each((_, el) => {
    const src = $(el).attr("data-src") || $(el).attr("src") || "";
    const resolved = resolveUrl(baseUrl, src);
    const lower = resolved.toLowerCase();
    if (
      resolved &&
      !lower.includes("logo") &&
      !lower.includes("banner") &&
      !lower.includes("/asset/img/opening") &&
      !lower.includes("/asset/img/closing")
    ) {
      pages.push(buildProxyImageUrl(resolved, baseUrl));
    }
  });

  if (pages.length === 0) return null;
  return {
    sourceId: "komiku",
    chapterId,
    title,
    pages,
    referer: baseUrl,
  };
}

export const komikuProvider: SourceProvider = {
  id: "komiku",

  async getPopular(baseUrl, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    const apiBase = getKomikuApiBase(baseUrl);
    const params = new URLSearchParams({ orderby: "meta_value_num" });
    if (category === "manga") params.set("tipe", "manga");
    if (category === "manhwa") params.set("tipe", "manhwa");
    const pagePath = page > 1 ? `page/${page}/` : "";
    const url = `${apiBase}/manga/${pagePath}?${params.toString()}`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Komiku HTTP ${res.status}`);
    const html = await res.text();
    return parseKomikuListHtml(html, baseUrl);
  },

  async getLatest(baseUrl, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    const apiBase = getKomikuApiBase(baseUrl);
    const params = new URLSearchParams({ orderby: "modified" });
    if (category === "manga") params.set("tipe", "manga");
    if (category === "manhwa") params.set("tipe", "manhwa");
    const pagePath = page > 1 ? `page/${page}/` : "";
    const url = `${apiBase}/manga/${pagePath}?${params.toString()}`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Komiku HTTP ${res.status}`);
    const html = await res.text();
    return parseKomikuListHtml(html, baseUrl);
  },

  async search(baseUrl, query, page = 1, category: ExploreCategoryFilter = "all") {
    if (category === "marvel") return [];
    const apiBase = getKomikuApiBase(baseUrl);
    const pagePath = page > 1 ? `page/${page}/` : "";
    const url = `${apiBase}/${pagePath}?post_type=manga&s=${encodeURIComponent(query)}`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Komiku Search HTTP ${res.status}`);
    const html = await res.text();
    const items = parseKomikuListHtml(html, baseUrl);
    if (category === "all") return items;
    return items.filter((c) => c.category === category);
  },

  async getComicDetail(baseUrl, comicId) {
    const comicUrl = decodeSlugId(comicId);
    const res = await fetchWithTimeout(comicUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();
    return parseKomikuDetailHtml(html, baseUrl, comicUrl);
  },

  async getChapterPages(baseUrl, chapterId) {
    const chapterUrl = decodeSlugId(chapterId);
    const res = await fetchWithTimeout(chapterUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();
    return parseKomikuChapterPagesHtml(html, baseUrl, chapterId);
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const apiBase = getKomikuApiBase(baseUrl);
      const res = await fetchWithTimeout(`${apiBase}/manga/?orderby=meta_value_num`, {
        timeoutMs: 6000,
      });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "komiku",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke Komiku API" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "komiku",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

import * as cheerio from "cheerio";
import { decodeSlugId, encodeSlugId, fetchWithTimeout } from "@/lib/sources/http";
import { buildProxyImageUrl } from "@/lib/sources/proxy-url";
import {
  dedupeMirrors,
  detectStreamType,
  extractUrlFromEmbedOrBase64,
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

const DAY_LABELS: Record<string, string> = {
  monday: "Senin",
  tuesday: "Selasa",
  wednesday: "Rabu",
  thursday: "Kamis",
  friday: "Jumat",
  saturday: "Sabtu",
  sunday: "Minggu",
  senin: "Senin",
  selasa: "Selasa",
  rabu: "Rabu",
  kamis: "Kamis",
  jumat: "Jumat",
  sabtu: "Sabtu",
  minggu: "Minggu",
};

function resolveUrl(baseUrl: string, href?: string): string {
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

export function parseAnoboyListHtml(html: string, baseUrl: string): AnimeSummary[] {
  const $ = cheerio.load(html);
  const items: AnimeSummary[] = [];
  const seen = new Set<string>();

  $("a.abch-card, .abch-card a, article a:has(img), .abch-grid a").each((_, el) => {
    const anchor = $(el).is("a") ? $(el) : $(el).find("a").first();
    const href = resolveUrl(baseUrl, anchor.attr("href"));
    if (!href || seen.has(href)) return;
    if (
      href.includes("?abch_view=") ||
      href === baseUrl ||
      href === `${baseUrl}/`
    ) {
      return;
    }

    const title =
      anchor.find(".abch-title, h3, h2").first().text().replace(/\s+/g, " ").trim() ||
      anchor.attr("title")?.replace(/\s+/g, " ").trim() ||
      anchor.find("img").attr("alt")?.trim() ||
      "";
    if (!title || title.length < 2) return;

    seen.add(href);
    const imgEl = anchor.find("img").first();
    const rawCoverUrl = resolveUrl(
      baseUrl,
      imgEl.attr("data-src") || imgEl.attr("src") || ""
    );

    const epMatch = title.match(/Episode\s*(\d+(?:\.\d+)?)/i);
    const epBadge =
      anchor.find(".abch-ep, .ep, .badge").first().text().trim() ||
      (epMatch ? `Ep. ${epMatch[1]}` : undefined);

    items.push({
      id: encodeSlugId(href),
      sourceId: "anoboy",
      sourceName: "Anoboy (Sub Indo)",
      title: title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
      rawCoverUrl,
      coverUrl: rawCoverUrl ? buildProxyImageUrl(rawCoverUrl, baseUrl) : "",
      language: "ID",
      latestEpisode: epBadge,
      isEpisodeLink: /episode-\d+/i.test(href),
    });
  });

  return items;
}

export function parseAnoboyScheduleHtml(html: string, baseUrl: string): ScheduleDay[] {
  const $ = cheerio.load(html);
  const days: ScheduleDay[] = [];

  $("h2, h3").each((_, headingEl) => {
    const rawHeading = $(headingEl).text().trim();
    const key = rawHeading.toLowerCase();
    const dayLabel = DAY_LABELS[key];
    if (!dayLabel) return;

    const section = $(headingEl).parent();
    let container = $(headingEl).next();
    if (container.find("a").length === 0) {
      container = section;
    }

    const items: AnimeSummary[] = [];
    const seen = new Set<string>();

    container.find("a[href]").each((__, a) => {
      const href = resolveUrl(baseUrl, $(a).attr("href"));
      if (!href || seen.has(href) || href.includes("?abch_view=")) return;
      const title =
        $(a).find(".abch-title, h4, span").first().text().replace(/\s+/g, " ").trim() ||
        $(a).attr("title")?.trim() ||
        $(a).text().replace(/\s+/g, " ").trim();
      if (!title || title.length < 2) return;

      seen.add(href);
      const img = $(a).find("img").first();
      const rawCoverUrl = resolveUrl(
        baseUrl,
        img.attr("data-src") || img.attr("src") || ""
      );

      items.push({
        id: encodeSlugId(href),
        sourceId: "anoboy",
        sourceName: "Anoboy (Sub Indo)",
        title: title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
        rawCoverUrl,
        coverUrl: rawCoverUrl ? buildProxyImageUrl(rawCoverUrl, baseUrl) : "",
        language: "ID",
      });
    });

    if (items.length > 0) {
      days.push({
        dayKey: key,
        dayLabel,
        items,
      });
    }
  });

  return days;
}

export function parseAnoboyEpisodeStreamsHtml(
  html: string,
  baseUrl: string,
  episodeId: string
): EpisodeStreamData | null {
  const $ = cheerio.load(html);
  const title = $("h1").first().text().replace(/\s+/g, " ").trim() || "Episode";
  const mirrors: VideoMirror[] = [];

  $("select.mirror option, [data-video], [data-embed]").each((idx, el) => {
    const rawVal =
      $(el).attr("value") ||
      $(el).attr("data-video") ||
      $(el).attr("data-embed") ||
      "";
    if (!rawVal) return;

    const url = extractUrlFromEmbedOrBase64(rawVal);
    if (!url) return;

    const label = $(el).text().replace(/\s+/g, " ").trim() || `Server ${idx + 1}`;
    mirrors.push({
      id: `anoboy-${idx}`,
      label,
      url,
      type: detectStreamType(url),
    });
  });

  // Fallback direct iframe on page
  $("iframe[src]").each((idx, el) => {
    const url = extractUrlFromEmbedOrBase64($(el).attr("src") || "");
    if (!url) return;
    mirrors.push({
      id: `anoboy-iframe-${idx}`,
      label: `Default Player ${idx + 1}`,
      url,
      type: detectStreamType(url),
    });
  });

  const cleanMirrors = dedupeMirrors(mirrors);
  if (cleanMirrors.length === 0) return null;

  // Try to detect prev/next episode and parent anime link (excluding header/nav)
  const $content = cheerio.load(html);
  $content("header, nav").remove();
  const prevHref = resolveUrl(
    baseUrl,
    $content("a[rel='prev'], a:contains('Prev'), a:contains('Sebelumnya')").first().attr("href")
  );
  const nextHref = resolveUrl(
    baseUrl,
    $content("a[rel='next'], a:contains('Next'), a:contains('Selanjutnya')").first().attr("href")
  );
  const parentAnimeHref = resolveUrl(
    baseUrl,
    $content("a[href*='/anime/']").first().attr("href")
  );

  return {
    sourceId: "anoboy",
    episodeId,
    title,
    animeId: parentAnimeHref ? encodeSlugId(parentAnimeHref) : undefined,
    mirrors: cleanMirrors,
    prevEpisodeId: prevHref && prevHref !== baseUrl ? encodeSlugId(prevHref) : undefined,
    nextEpisodeId: nextHref && nextHref !== baseUrl ? encodeSlugId(nextHref) : undefined,
  };
}

export function parseAnoboyDetailHtml(
  html: string,
  baseUrl: string,
  animeUrl: string
): AnimeDetail | null {
  const $ = cheerio.load(html);
  const title = $("h1").first().text().replace(/\s+/g, " ").trim();
  if (!title) return null;

  const imgEl = $(".abch-poster img, .thumb img, article img, .entry-content img").first();
  const rawCoverUrl = resolveUrl(
    baseUrl,
    imgEl.attr("data-src") || imgEl.attr("src") || ""
  );
  const description = $(".abch-synopsis, .entry-content p, .sinopsis p")
    .first()
    .text()
    .replace(/\s+/g, " ")
    .trim();

  const genres = $(".abch-genres a, .genxed a, a[href*='/genre/']")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean)
    .slice(0, 10);

  const episodes: AnimeEpisode[] = [];
  const seen = new Set<string>();

  $("a[href*='episode-'], .eplister a, .abch-ep-list a").each((_, el) => {
    const href = resolveUrl(baseUrl, $(el).attr("href"));
    if (!href || seen.has(href)) return;
    const epTitle = $(el).text().replace(/\s+/g, " ").trim();
    if (!epTitle) return;
    seen.add(href);

    const numMatch = epTitle.match(/(?:episode|ep\.?)\s*(\d+(?:\.\d+)?)/i) || href.match(/episode-(\d+)/i);
    episodes.push({
      id: encodeSlugId(href),
      title: epTitle,
      episodeNumber: numMatch ? numMatch[1] : String(episodes.length + 1),
    });
  });

  // If this URL itself is an episode page and no episode list found, add itself as playable episode
  if (episodes.length === 0 && /episode-\d+/i.test(animeUrl)) {
    const numMatch = animeUrl.match(/episode-(\d+)/i);
    episodes.push({
      id: encodeSlugId(animeUrl),
      title,
      episodeNumber: numMatch ? numMatch[1] : "1",
    });
  }

  return {
    id: encodeSlugId(animeUrl),
    sourceId: "anoboy",
    sourceName: "Anoboy (Sub Indo)",
    title: title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
    rawCoverUrl,
    coverUrl: rawCoverUrl ? buildProxyImageUrl(rawCoverUrl, baseUrl) : "",
    language: "ID",
    description,
    genres,
    episodes,
  };
}

export const anoboyProvider: AnimeSourceProvider = {
  id: "anoboy",

  async getOngoing(baseUrl, page = 1) {
    const paged = page > 1 ? `&paged=${page}` : "";
    const res = await fetchWithTimeout(`${baseUrl}/?abch_view=ongoing${paged}`, {
      timeoutMs: 9000,
    });
    if (!res.ok) throw new Error(`Anoboy HTTP ${res.status}`);
    const html = await res.text();
    return parseAnoboyListHtml(html, baseUrl);
  },

  async getLatest(baseUrl, page = 1) {
    const paged = page > 1 ? `&paged=${page}` : "";
    const res = await fetchWithTimeout(`${baseUrl}/?abch_view=latest${paged}`, {
      timeoutMs: 9000,
    });
    if (!res.ok) throw new Error(`Anoboy HTTP ${res.status}`);
    const html = await res.text();
    return parseAnoboyListHtml(html, baseUrl);
  },

  async getPopular(baseUrl, page = 1) {
    const paged = page > 1 ? `&paged=${page}` : "";
    const res = await fetchWithTimeout(`${baseUrl}/?abch_view=recommended${paged}`, {
      timeoutMs: 9000,
    });
    if (!res.ok) throw new Error(`Anoboy HTTP ${res.status}`);
    const html = await res.text();
    return parseAnoboyListHtml(html, baseUrl);
  },

  async search(baseUrl, query, page = 1) {
    const pagePath = page > 1 ? `page/${page}/` : "";
    const res = await fetchWithTimeout(
      `${baseUrl}/${pagePath}?s=${encodeURIComponent(query)}`,
      { timeoutMs: 9000 }
    );
    if (!res.ok) throw new Error(`Anoboy Search HTTP ${res.status}`);
    const html = await res.text();
    return parseAnoboyListHtml(html, baseUrl);
  },

  async getSchedule(baseUrl) {
    const res = await fetchWithTimeout(`${baseUrl}/?abch_view=schedule`, {
      timeoutMs: 9000,
    });
    if (!res.ok) throw new Error(`Anoboy Schedule HTTP ${res.status}`);
    const html = await res.text();
    return parseAnoboyScheduleHtml(html, baseUrl);
  },

  async getAnimeDetail(baseUrl, animeId) {
    const targetUrl = decodeSlugId(animeId);
    const res = await fetchWithTimeout(targetUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();

    // If user clicked an episode card from homepage, try resolving its parent /anime/ series page first (ignoring header/nav)
    if (/episode-\d+/i.test(targetUrl)) {
      const $ = cheerio.load(html);
      $("header, nav").remove();
      const parentHref = resolveUrl(baseUrl, $("a[href*='/anime/']").first().attr("href"));
      if (parentHref && parentHref !== targetUrl) {
        const parentRes = await fetchWithTimeout(parentHref, { timeoutMs: 9000 }).catch(() => null);
        if (parentRes && parentRes.ok) {
          const parentHtml = await parentRes.text();
          const detail = parseAnoboyDetailHtml(parentHtml, baseUrl, parentHref);
          if (detail && detail.episodes.length > 0) {
            return detail;
          }
        }
      }
    }

    return parseAnoboyDetailHtml(html, baseUrl, targetUrl);
  },

  async getEpisodeStreams(baseUrl, episodeId) {
    const epUrl = decodeSlugId(episodeId);
    const res = await fetchWithTimeout(epUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();
    return parseAnoboyEpisodeStreamsHtml(html, baseUrl, episodeId);
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const res = await fetchWithTimeout(baseUrl, { timeoutMs: 6000 });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "anoboy",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke Anoboy" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "anoboy",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

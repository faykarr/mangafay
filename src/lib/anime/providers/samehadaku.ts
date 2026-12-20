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
  VideoMirror,
} from "../types";
import type { HealthCheckResult } from "@/lib/sources/types";

function resolveUrl(baseUrl: string, href?: string): string {
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

export function parseSamehadakuListHtml(html: string, baseUrl: string): AnimeSummary[] {
  const $ = cheerio.load(html);
  const items: AnimeSummary[] = [];
  const seen = new Set<string>();

  $("article.bs, .bsx, .listupd article, .animpost").each((_, el) => {
    const card = $(el);
    const linkEl = card.find("a[href]").first();
    const href = resolveUrl(baseUrl, linkEl.attr("href"));
    if (!href || seen.has(href)) return;

    const title =
      card.find(".tt, h2, h3").first().clone().children().remove().end().text().replace(/\s+/g, " ").trim() ||
      linkEl.attr("title")?.replace(/\s+/g, " ").trim() ||
      card.find("img").attr("alt")?.trim() ||
      "";
    if (!title || title.length < 2) return;

    seen.add(href);
    const imgEl = card.find("img").first();
    const rawCoverUrl = resolveUrl(
      baseUrl,
      imgEl.attr("data-src") || imgEl.attr("src") || ""
    );

    const latestEpisode = card.find(".epx, .bt .epx").first().text().trim() || undefined;
    const type = card.find(".typez").first().text().trim() || undefined;

    items.push({
      id: encodeSlugId(href),
      sourceId: "samehadaku",
      sourceName: "Samehadaku (Sub Indo)",
      title: title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
      rawCoverUrl,
      coverUrl: rawCoverUrl ? buildProxyImageUrl(rawCoverUrl, baseUrl) : "",
      language: "ID",
      latestEpisode,
      type,
      isEpisodeLink: /episode-\d+/i.test(href),
    });
  });

  return items;
}

export function parseSamehadakuDetailHtml(
  html: string,
  baseUrl: string,
  animeUrl: string
): AnimeDetail | null {
  const $ = cheerio.load(html);
  const title = $("h1.entry-title, h1").first().text().replace(/\s+/g, " ").trim();
  if (!title) return null;

  const imgEl = $(".thumb img, .thumbook img").first();
  const rawCoverUrl = resolveUrl(
    baseUrl,
    imgEl.attr("data-src") || imgEl.attr("src") || ""
  );
  const description = $(".entry-content[itemprop='description'] p, .desc p, .synp p")
    .first()
    .text()
    .replace(/\s+/g, " ")
    .trim();

  const genres = $(".genxed a, .genre-info a")
    .map((_, el) => $(el).text().trim())
    .get()
    .filter(Boolean)
    .slice(0, 10);

  let status: string | undefined;
  let studio: string | undefined;
  $(".spe span").each((_, el) => {
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (/status:/i.test(text)) status = text.replace(/status:\s*/i, "").trim();
    if (/studio:/i.test(text)) studio = text.replace(/studio:\s*/i, "").trim();
  });

  const episodes: AnimeEpisode[] = [];
  const seen = new Set<string>();

  $(".eplister ul li a, .lstepsiode ul li a").each((_, el) => {
    const href = resolveUrl(baseUrl, $(el).attr("href"));
    if (!href || seen.has(href)) return;
    seen.add(href);

    const epNum = $(el).find(".epl-num").text().trim();
    const epTitleRaw =
      $(el).find(".epl-title").text().trim() ||
      $(el).text().replace(/\s+/g, " ").trim();
    const publishedAt = $(el).find(".epl-date").text().trim() || undefined;
    const numMatch = epNum || epTitleRaw.match(/episode\s*(\d+(?:\.\d+)?)/i)?.[1] || String(episodes.length + 1);

    episodes.push({
      id: encodeSlugId(href),
      title: epTitleRaw.replace(/\s*Subtitle Indonesia$/i, "").trim(),
      episodeNumber: numMatch,
      publishedAt,
    });
  });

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
    sourceId: "samehadaku",
    sourceName: "Samehadaku (Sub Indo)",
    title: title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
    rawCoverUrl,
    coverUrl: rawCoverUrl ? buildProxyImageUrl(rawCoverUrl, baseUrl) : "",
    language: "ID",
    description,
    status,
    studio,
    genres,
    episodes,
  };
}

export function parseSamehadakuEpisodeStreamsHtml(
  html: string,
  baseUrl: string,
  episodeId: string
): EpisodeStreamData | null {
  const $ = cheerio.load(html);
  const title = $("h1.entry-title, h1").first().text().replace(/\s+/g, " ").trim() || "Episode";
  const mirrors: VideoMirror[] = [];

  $("select.mirror option").each((idx, el) => {
    const val = $(el).attr("value") || "";
    if (!val) return;
    const url = extractUrlFromEmbedOrBase64(val);
    if (!url) return;
    const label = $(el).text().replace(/\s+/g, " ").trim() || `Mirror ${idx + 1}`;
    mirrors.push({
      id: `samehadaku-m-${idx}`,
      label,
      url,
      type: detectStreamType(url),
    });
  });

  $("#embed_holder iframe, .player-embed iframe, iframe[src]").each((idx, el) => {
    const url = extractUrlFromEmbedOrBase64($(el).attr("src") || "");
    if (!url) return;
    mirrors.push({
      id: `samehadaku-if-${idx}`,
      label: `Server Utama ${idx + 1}`,
      url,
      type: detectStreamType(url),
    });
  });

  const cleanMirrors = dedupeMirrors(mirrors);
  if (cleanMirrors.length === 0) return null;

  const prevHref = resolveUrl(baseUrl, $(".naveps a[rel='prev'], .nvs a:contains('Prev')").first().attr("href"));
  const nextHref = resolveUrl(baseUrl, $(".naveps a[rel='next'], .nvs a:contains('Next')").first().attr("href"));
  const parentHref = resolveUrl(baseUrl, $(".naveps .nvsc a, a[href*='/anime/']").first().attr("href"));

  return {
    sourceId: "samehadaku",
    episodeId,
    title: title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
    animeId: parentHref ? encodeSlugId(parentHref) : undefined,
    mirrors: cleanMirrors,
    prevEpisodeId: prevHref && prevHref !== baseUrl ? encodeSlugId(prevHref) : undefined,
    nextEpisodeId: nextHref && nextHref !== baseUrl ? encodeSlugId(nextHref) : undefined,
  };
}

export const samehadakuProvider: AnimeSourceProvider = {
  id: "samehadaku",

  async getOngoing(baseUrl, page = 1) {
    const paged = page > 1 ? `&page=${page}` : "";
    const res = await fetchWithTimeout(`${baseUrl}/anime/?status=ongoing&order=update${paged}`, {
      timeoutMs: 9000,
    }).catch(() => null);
    if (res && res.ok) {
      const list = parseSamehadakuListHtml(await res.text(), baseUrl);
      if (list.length > 0) return list;
    }
    const homeUrl = page > 1 ? `${baseUrl}/page/${page}/` : baseUrl;
    const homeRes = await fetchWithTimeout(homeUrl, { timeoutMs: 9000 });
    if (!homeRes.ok) throw new Error(`Samehadaku HTTP ${homeRes.status}`);
    return parseSamehadakuListHtml(await homeRes.text(), baseUrl);
  },

  async getLatest(baseUrl, page = 1) {
    const homeUrl = page > 1 ? `${baseUrl}/page/${page}/` : baseUrl;
    const res = await fetchWithTimeout(homeUrl, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Samehadaku HTTP ${res.status}`);
    return parseSamehadakuListHtml(await res.text(), baseUrl);
  },

  async getPopular(baseUrl, page = 1) {
    const paged = page > 1 ? `&page=${page}` : "";
    const res = await fetchWithTimeout(`${baseUrl}/anime/?order=popular${paged}`, {
      timeoutMs: 9000,
    }).catch(() => null);
    if (res && res.ok) {
      const list = parseSamehadakuListHtml(await res.text(), baseUrl);
      if (list.length > 0) return list;
    }
    const homeUrl = page > 1 ? `${baseUrl}/page/${page}/` : baseUrl;
    const homeRes = await fetchWithTimeout(homeUrl, { timeoutMs: 9000 });
    if (!homeRes.ok) throw new Error(`Samehadaku HTTP ${homeRes.status}`);
    return parseSamehadakuListHtml(await homeRes.text(), baseUrl);
  },

  async search(baseUrl, query, page = 1) {
    const pagePath = page > 1 ? `page/${page}/` : "";
    const res = await fetchWithTimeout(
      `${baseUrl}/${pagePath}?s=${encodeURIComponent(query)}`,
      { timeoutMs: 9000 }
    );
    if (!res.ok) throw new Error(`Samehadaku Search HTTP ${res.status}`);
    return parseSamehadakuListHtml(await res.text(), baseUrl);
  },

  async getAnimeDetail(baseUrl, animeId) {
    const targetUrl = decodeSlugId(animeId);
    const res = await fetchWithTimeout(targetUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();

    if (/episode-\d+/i.test(targetUrl)) {
      const $ = cheerio.load(html);
      const parentHref = resolveUrl(baseUrl, $(".naveps .nvsc a, a[href*='/anime/']").first().attr("href"));
      if (parentHref && parentHref !== targetUrl) {
        const parentRes = await fetchWithTimeout(parentHref, { timeoutMs: 9000 }).catch(() => null);
        if (parentRes && parentRes.ok) {
          const detail = parseSamehadakuDetailHtml(await parentRes.text(), baseUrl, parentHref);
          if (detail && detail.episodes.length > 0) return detail;
        }
      }
    }

    return parseSamehadakuDetailHtml(html, baseUrl, targetUrl);
  },

  async getEpisodeStreams(baseUrl, episodeId) {
    const epUrl = decodeSlugId(episodeId);
    const res = await fetchWithTimeout(epUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();
    return parseSamehadakuEpisodeStreamsHtml(html, baseUrl, episodeId);
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const res = await fetchWithTimeout(baseUrl, { timeoutMs: 6000 });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "samehadaku",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke Samehadaku" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "samehadaku",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

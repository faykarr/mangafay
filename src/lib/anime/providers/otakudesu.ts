import * as cheerio from "cheerio";
import {
  decodeSlugId,
  DEFAULT_USER_AGENT,
  encodeSlugId,
  fetchWithTimeout,
} from "@/lib/sources/http";
import { buildProxyImageUrl } from "@/lib/sources/proxy-url";
import {
  dedupeMirrors,
  extractUrlFromEmbedOrBase64,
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

const OTAKUDESU_NONCE_ACTION = "aa1208d27f29ca340c92c66d1926f13f";
const OTAKUDESU_MIRROR_ACTION = "2a3505c93b0035d3f455df82bf976b84";

const DAY_MAP: Record<string, { key: string; label: string }> = {
  senin: { key: "monday", label: "Senin" },
  selasa: { key: "tuesday", label: "Selasa" },
  rabu: { key: "wednesday", label: "Rabu" },
  kamis: { key: "thursday", label: "Kamis" },
  jumat: { key: "friday", label: "Jumat" },
  sabtu: { key: "saturday", label: "Sabtu" },
  minggu: { key: "sunday", label: "Minggu" },
};

function resolveUrl(baseUrl: string, href?: string): string {
  if (!href) return "";
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return "";
  }
}

export function parseOtakudesuListHtml(
  html: string,
  baseUrl: string
): AnimeSummary[] {
  const $ = cheerio.load(html);
  const items: AnimeSummary[] = [];
  const seen = new Set<string>();

  // Ongoing / Complete cards (.venz ul li) AND Search cards (.chivsrc li)
  $(".venz ul li, ul.chivsrc li").each((_, el) => {
    const card = $(el);
    const linkEl = card.find("a[href*='/anime/']").first();
    const href = resolveUrl(baseUrl, linkEl.attr("href"));
    if (!href || seen.has(href)) return;

    const title =
      card.find("h2.jdlflm, h2 a").first().text().replace(/\s+/g, " ").trim() ||
      linkEl.attr("title")?.trim() ||
      "";
    if (!title || title.length < 2) return;

    seen.add(href);
    const imgEl = card.find("img").first();
    const rawCoverUrl = resolveUrl(
      baseUrl,
      imgEl.attr("data-src") || imgEl.attr("src") || ""
    );
    const latestEpisode =
      card.find(".epz").first().text().replace(/\s+/g, " ").trim() || undefined;

    items.push({
      id: encodeSlugId(href),
      sourceId: "otakudesu",
      sourceName: "Otakudesu (Sub Indo)",
      title: title.replace(/\s*Subtitle Indonesia$/i, "").trim(),
      rawCoverUrl,
      coverUrl: rawCoverUrl ? buildProxyImageUrl(rawCoverUrl, baseUrl) : "",
      language: "ID",
      latestEpisode,
    });
  });

  return items;
}

export function parseOtakudesuScheduleHtml(
  html: string,
  baseUrl: string
): ScheduleDay[] {
  const $ = cheerio.load(html);
  const days: ScheduleDay[] = [];

  $(".kglist321").each((_, el) => {
    const heading = $(el).find("h2").first().text().trim().toLowerCase();
    const mapped = DAY_MAP[heading];
    if (!mapped) return;

    const items: AnimeSummary[] = [];
    const seen = new Set<string>();

    $(el)
      .find("ul li a[href*='/anime/']")
      .each((__, a) => {
        const href = resolveUrl(baseUrl, $(a).attr("href"));
        const title = $(a).text().replace(/\s+/g, " ").trim();
        if (!href || !title || seen.has(href)) return;
        seen.add(href);

        items.push({
          id: encodeSlugId(href),
          sourceId: "otakudesu",
          sourceName: "Otakudesu (Sub Indo)",
          title,
          rawCoverUrl: "",
          coverUrl: "",
          language: "ID",
        });
      });

    if (items.length > 0) {
      days.push({
        dayKey: mapped.key,
        dayLabel: mapped.label,
        items,
      });
    }
  });

  return days;
}

export function parseOtakudesuDetailHtml(
  html: string,
  baseUrl: string,
  animeUrl: string
): AnimeDetail | null {
  const $ = cheerio.load(html);
  const title = $(".jdlrx h1, h1")
    .first()
    .text()
    .replace(/\s*Subtitle Indonesia$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) return null;

  const imgEl = $(".fotoanime img").first();
  const rawCoverUrl = resolveUrl(
    baseUrl,
    imgEl.attr("data-src") || imgEl.attr("src") || ""
  );

  const description = $(".sinopc p")
    .map((_, p) => $(p).text().trim())
    .get()
    .filter(Boolean)
    .join("\n\n");

  const genres: string[] = [];
  let status: string | undefined;
  let studio: string | undefined;

  $(".infozingle p").each((_, p) => {
    const text = $(p).text().replace(/\s+/g, " ").trim();
    if (/^Status\s*:/i.test(text)) status = text.replace(/^Status\s*:\s*/i, "");
    if (/^Studio\s*:/i.test(text)) studio = text.replace(/^Studio\s*:\s*/i, "");
    if (/^Genre\s*:/i.test(text)) {
      $(p)
        .find("a")
        .each((__, a) => {
          const g = $(a).text().trim();
          if (g) genres.push(g);
        });
    }
  });

  const episodes: AnimeEpisode[] = [];
  const seen = new Set<string>();

  $(".episodelist ul li").each((_, li) => {
    const a = $(li).find("a[href*='/episode/']").first();
    const href = resolveUrl(baseUrl, a.attr("href"));
    if (!href || seen.has(href)) return;
    seen.add(href);

    const epTitle = a
      .text()
      .replace(/\s*Subtitle Indonesia$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const publishedAt = $(li).find(".zeebr").first().text().trim() || undefined;
    const numMatch = epTitle.match(/episode\s*(\d+(?:\.\d+)?)/i);

    episodes.push({
      id: encodeSlugId(href),
      title: epTitle,
      episodeNumber: numMatch ? numMatch[1] : String(episodes.length + 1),
      publishedAt,
    });
  });

  return {
    id: encodeSlugId(animeUrl),
    sourceId: "otakudesu",
    sourceName: "Otakudesu (Sub Indo)",
    title,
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

interface RawOtakudesuMirrorRef {
  quality: string;
  serverName: string;
  dataContent: string;
}

export function extractOtakudesuMirrorRefs(html: string): {
  title: string;
  defaultIframeUrl: string;
  mirrorRefs: RawOtakudesuMirrorRef[];
  prevHref: string;
  nextHref: string;
  parentAnimeHref: string;
} {
  const $ = cheerio.load(html);
  const title =
    $("h1.posttl, h1")
      .first()
      .text()
      .replace(/\s*Subtitle Indonesia$/i, "")
      .replace(/\s+/g, " ")
      .trim() || "Episode";

  const defaultIframeUrl = extractUrlFromEmbedOrBase64(
    $(".responsive-embed-stream iframe, #pembed iframe").first().attr("src") || ""
  );

  const mirrorRefs: RawOtakudesuMirrorRef[] = [];
  const qualityOrder = ["m1080p", "m720p", "m480p", "m360p"];

  for (const cls of qualityOrder) {
    const qualityLabel = cls.slice(1); // "1080p", "720p", "480p", "360p"
    $(`.mirrorstream ul.${cls} li a`).each((_, a) => {
      const dataContent = $(a).attr("data-content") || "";
      const serverName = $(a).text().replace(/\s+/g, " ").trim();
      if (dataContent && serverName) {
        mirrorRefs.push({
          quality: qualityLabel,
          serverName,
          dataContent,
        });
      }
    });
  }

  const prevHref =
    $(".flir a:contains('Previous'), .flir a:contains('Sebelumnya')").first().attr("href") || "";
  const nextHref =
    $(".flir a:contains('Next'), .flir a:contains('Selanjutnya')").first().attr("href") || "";
  const parentAnimeHref =
    $(".flir a:contains('See All'), .flir a[href*='/anime/']").first().attr("href") || "";

  return {
    title,
    defaultIframeUrl,
    mirrorRefs,
    prevHref,
    nextHref,
    parentAnimeHref,
  };
}

async function resolveOtakudesuMirrors(
  baseUrl: string,
  episodeUrl: string,
  refs: RawOtakudesuMirrorRef[]
): Promise<VideoMirror[]> {
  if (refs.length === 0) return [];

  const ajaxUrl = `${baseUrl}/wp-admin/admin-ajax.php`;
  const nonceRes = await fetchWithTimeout(ajaxUrl, {
    method: "POST",
    timeoutMs: 6000,
    headers: {
      "User-Agent": DEFAULT_USER_AGENT,
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: episodeUrl,
    },
    body: `action=${OTAKUDESU_NONCE_ACTION}`,
  }).catch(() => null);

  if (!nonceRes || !nonceRes.ok) return [];
  const nonceJson = (await nonceRes.json().catch(() => null)) as {
    data?: string;
  } | null;
  const nonce = nonceJson?.data;
  if (!nonce) return [];

  // Resolve up to 3 servers per quality in parallel for fast response
  const perQualityCount: Record<string, number> = {};
  const selectedRefs = refs.filter((ref) => {
    const count = perQualityCount[ref.quality] || 0;
    if (count >= 3) return false;
    perQualityCount[ref.quality] = count + 1;
    return true;
  });

  const settled = await Promise.allSettled(
    selectedRefs.map(async (ref, idx): Promise<VideoMirror | null> => {
      const payload = JSON.parse(
        Buffer.from(ref.dataContent, "base64").toString("utf8")
      ) as Record<string, string | number>;

      const body = new URLSearchParams();
      for (const [k, v] of Object.entries(payload)) {
        body.set(k, String(v));
      }
      body.set("nonce", nonce);
      body.set("action", OTAKUDESU_MIRROR_ACTION);

      const res = await fetchWithTimeout(ajaxUrl, {
        method: "POST",
        timeoutMs: 6000,
        headers: {
          "User-Agent": DEFAULT_USER_AGENT,
          "Content-Type": "application/x-www-form-urlencoded",
          Referer: episodeUrl,
        },
        body: body.toString(),
      });
      if (!res.ok) return null;
      const json = (await res.json().catch(() => null)) as { data?: string } | null;
      if (!json?.data) return null;

      const url = extractUrlFromEmbedOrBase64(json.data);
      if (!url) return null;
      const resolved = await resolveDirectStreamFromEmbed(url);

      return {
        id: `otaku-${ref.quality}-${idx}`,
        label:
          resolved.type === "direct"
            ? `⚡ ${ref.serverName} (${ref.quality})`
            : `${ref.serverName} (${ref.quality})`,
        quality: ref.quality,
        url: resolved.url,
        type: resolved.type,
      };
    })
  );

  return settled
    .map((r) => (r.status === "fulfilled" ? r.value : null))
    .filter((m): m is VideoMirror => m !== null);
}

export const otakudesuProvider: AnimeSourceProvider = {
  id: "otakudesu",

  async getOngoing(baseUrl, page = 1) {
    const path = page > 1 ? `/ongoing-anime/page/${page}/` : "/ongoing-anime/";
    const res = await fetchWithTimeout(`${baseUrl}${path}`, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Otakudesu HTTP ${res.status}`);
    return parseOtakudesuListHtml(await res.text(), baseUrl);
  },

  async getLatest(baseUrl, page = 1) {
    return this.getOngoing(baseUrl, page);
  },

  async getPopular(baseUrl, page = 1) {
    const path = page > 1 ? `/complete-anime/page/${page}/` : "/complete-anime/";
    const res = await fetchWithTimeout(`${baseUrl}${path}`, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Otakudesu HTTP ${res.status}`);
    return parseOtakudesuListHtml(await res.text(), baseUrl);
  },

  async search(baseUrl, query, page = 1) {
    const pagePath = page > 1 ? `page/${page}/` : "";
    const url = `${baseUrl}/${pagePath}?s=${encodeURIComponent(query)}&post_type=anime`;
    const res = await fetchWithTimeout(url, { timeoutMs: 9000 });
    if (!res.ok) throw new Error(`Otakudesu Search HTTP ${res.status}`);
    return parseOtakudesuListHtml(await res.text(), baseUrl);
  },

  async getSchedule(baseUrl) {
    const res = await fetchWithTimeout(`${baseUrl}/jadwal-rilis/`, {
      timeoutMs: 9000,
    });
    if (!res.ok) throw new Error(`Otakudesu Schedule HTTP ${res.status}`);
    return parseOtakudesuScheduleHtml(await res.text(), baseUrl);
  },

  async getAnimeDetail(baseUrl, animeId) {
    const targetUrl = decodeSlugId(animeId);
    const res = await fetchWithTimeout(targetUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    return parseOtakudesuDetailHtml(await res.text(), baseUrl, targetUrl);
  },

  async getEpisodeStreams(baseUrl, episodeId): Promise<EpisodeStreamData | null> {
    const epUrl = decodeSlugId(episodeId);
    const res = await fetchWithTimeout(epUrl, { timeoutMs: 10000 });
    if (!res.ok) return null;
    const html = await res.text();

    const parsed = extractOtakudesuMirrorRefs(html);
    const resolvedMirrors = await resolveOtakudesuMirrors(
      baseUrl,
      epUrl,
      parsed.mirrorRefs
    );

    const mirrors: VideoMirror[] = [...resolvedMirrors];
    if (parsed.defaultIframeUrl) {
      const resolvedDefault = await resolveDirectStreamFromEmbed(
        parsed.defaultIframeUrl
      );
      mirrors.push({
        id: "otaku-default",
        label:
          resolvedDefault.type === "direct"
            ? "⚡ MangaFay Direct (HD)"
            : "Desustream Default (480p)",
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

    const prevUrl = resolveUrl(baseUrl, parsed.prevHref);
    const nextUrl = resolveUrl(baseUrl, parsed.nextHref);
    const parentUrl = resolveUrl(baseUrl, parsed.parentAnimeHref);

    return {
      sourceId: "otakudesu",
      episodeId,
      title: parsed.title,
      animeId: parentUrl ? encodeSlugId(parentUrl) : undefined,
      mirrors: cleanMirrors,
      prevEpisodeId: prevUrl ? encodeSlugId(prevUrl) : undefined,
      nextEpisodeId: nextUrl ? encodeSlugId(nextUrl) : undefined,
    };
  },

  async healthCheck(baseUrl): Promise<HealthCheckResult> {
    const start = Date.now();
    try {
      const res = await fetchWithTimeout(`${baseUrl}/ongoing-anime/`, {
        timeoutMs: 6000,
      });
      const latencyMs = Date.now() - start;
      return {
        sourceId: "otakudesu",
        ok: res.ok,
        latencyMs,
        message: res.ok ? "Terhubung ke Otakudesu" : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        sourceId: "otakudesu",
        ok: false,
        latencyMs: Date.now() - start,
        message: err instanceof Error ? err.message : "Gagal terhubung",
      };
    }
  },
};

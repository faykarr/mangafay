import { fetchWithTimeout } from "@/lib/sources/http";
import type { VideoMirror } from "./types";

function cleanStreamUrl(raw: string): string {
  const trimmed = raw.trim().replace(/&amp;/g, "&");
  if (!trimmed || trimmed === "about:blank") return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    // Remove ad query parameters if present
    parsed.searchParams.delete("ads");
    return parsed.toString();
  } catch {
    return "";
  }
}

export function detectStreamType(url: string): "direct" | "embed" {
  const lower = url.toLowerCase();
  if (
    lower.includes(".mp4") ||
    lower.includes(".m3u8") ||
    lower.includes(".webm")
  ) {
    return "direct";
  }
  return "embed";
}

export function extractUrlFromEmbedOrBase64(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return cleanStreamUrl(trimmed);
  }

  let candidate = trimmed;
  // If not starting with <, try base64 decode
  if (!candidate.includes("<iframe") && !candidate.includes("<video")) {
    try {
      const decoded = Buffer.from(candidate, "base64").toString("utf8");
      if (decoded.includes("http")) {
        candidate = decoded;
      }
    } catch {
      return "";
    }
  }

  const srcMatch = candidate.match(/src=["']([^"']+)["']/i);
  if (srcMatch?.[1]) {
    return cleanStreamUrl(srcMatch[1]);
  }

  if (candidate.startsWith("http://") || candidate.startsWith("https://")) {
    return cleanStreamUrl(candidate);
  }

  return "";
}

export function dedupeMirrors(mirrors: VideoMirror[]): VideoMirror[] {
  const seen = new Set<string>();
  const result: VideoMirror[] = [];

  for (const m of mirrors) {
    if (!m.url || seen.has(m.url)) continue;
    seen.add(m.url);
    result.push(m);
  }

  // Prioritize direct streams (Custom MangaFay Player) and Google Blogger CDN
  result.sort((a, b) => {
    const score = (m: VideoMirror) => {
      if (m.type === "direct") return 0;
      if (m.url.includes("blogger.com")) return 1;
      if (m.url.includes("filedon.co")) return 2;
      if (m.url.includes("desustream")) return 9; // desustream iframe blocks cross-origin frame-ancestors
      return 3;
    };
    return score(a) - score(b);
  });

  return result;
}

/**
 * Attempts to extract a direct .mp4/.m3u8 media URL from embed hosts (such as desustream.net / odcdn / odstream)
 * so the video can be played inside MangaFay's Custom HTML5 Video Player without iframe CSP blocking or ads.
 */
export async function resolveDirectStreamFromEmbed(
  embedUrl: string
): Promise<{ url: string; type: "direct" | "embed" }> {
  if (detectStreamType(embedUrl) === "direct") {
    return { url: embedUrl, type: "direct" };
  }

  const lower = embedUrl.toLowerCase();
  const shouldExtract =
    lower.includes("desustream") ||
    lower.includes("odcdn") ||
    lower.includes("odstream") ||
    lower.includes("ondesu");

  if (!shouldExtract) {
    return { url: embedUrl, type: "embed" };
  }

  try {
    const res = await fetchWithTimeout(embedUrl, { timeoutMs: 6000 });
    if (!res.ok) return { url: embedUrl, type: "embed" };
    const html = await res.text();
    const matches = [
      ...html.matchAll(
        /https?:\/\/[^\s"'<>\\]+(?:\.mp4|\.m3u8|googlevideo\.com\/videoplayback)[^\s"'<>\\]*/gi
      ),
    ];

    for (const m of matches) {
      const candidate = m[0]
        .replace(/\\u0026/g, "&")
        .replace(/\\\//g, "/")
        .replace(/&amp;/g, "&");
      if (candidate.startsWith("http")) {
        return { url: candidate, type: "direct" };
      }
    }
  } catch {
    // fallback to embed
  }

  return { url: embedUrl, type: "embed" };
}

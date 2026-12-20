import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_USER_AGENT, isSafeRemoteUrl } from "@/lib/sources/http";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url") || "";
  const referer = searchParams.get("referer") || "";

  if (!rawUrl || !isSafeRemoteUrl(rawUrl)) {
    return NextResponse.json(
      { error: "URL gambar tidak valid atau diblokir demi keamanan." },
      { status: 400 }
    );
  }

  try {
    const headers: Record<string, string> = {
      "User-Agent": DEFAULT_USER_AGENT,
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    };

    if (referer && isSafeRemoteUrl(referer)) {
      headers["Referer"] = referer;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    const upstream = await fetch(rawUrl, {
      headers,
      signal: controller.signal,
      cache: "force-cache",
    }).finally(() => clearTimeout(timer));

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Gagal memuat gambar (HTTP ${upstream.status})` },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/") && !contentType.includes("octet-stream")) {
      return NextResponse.json(
        { error: "Respon dari server sumber bukan gambar." },
        { status: 415 }
      );
    }

    const buffer = await upstream.arrayBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Terjadi kesalahan saat memuat gambar.",
      },
      { status: 502 }
    );
  }
}

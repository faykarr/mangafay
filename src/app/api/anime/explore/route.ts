import { NextRequest, NextResponse } from "next/server";
import { exploreAnime } from "@/lib/anime/registry";
import type { AnimeExploreMode } from "@/lib/anime/types";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawMode = searchParams.get("mode") || "ongoing";
  const mode: AnimeExploreMode =
    rawMode === "latest" || rawMode === "popular" ? rawMode : "ongoing";
  const sourceId = searchParams.get("source") || "all";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);

  try {
    const result = await exploreAnime({ mode, sourceId, page });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat katalog anime." },
      { status: 500 }
    );
  }
}

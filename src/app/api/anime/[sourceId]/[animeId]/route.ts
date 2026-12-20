import { NextRequest, NextResponse } from "next/server";
import { fetchAnimeDetail } from "@/lib/anime/registry";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sourceId: string; animeId: string }> }
) {
  const { sourceId, animeId } = await context.params;
  try {
    const detail = await fetchAnimeDetail(sourceId, decodeURIComponent(animeId));
    if (!detail) {
      return NextResponse.json(
        { error: "Anime tidak ditemukan atau sumber tidak dapat diakses." },
        { status: 404 }
      );
    }
    return NextResponse.json({ anime: detail });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat detail anime." },
      { status: 500 }
    );
  }
}

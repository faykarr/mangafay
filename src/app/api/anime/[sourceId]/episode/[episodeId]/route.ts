import { NextRequest, NextResponse } from "next/server";
import { fetchEpisodeStreams } from "@/lib/anime/registry";

export const maxDuration = 30;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sourceId: string; episodeId: string }> }
) {
  const { sourceId, episodeId } = await context.params;
  try {
    const stream = await fetchEpisodeStreams(sourceId, decodeURIComponent(episodeId));
    if (!stream) {
      return NextResponse.json(
        { error: "Stream video tidak ditemukan untuk episode ini." },
        { status: 404 }
      );
    }
    return NextResponse.json({ episode: stream });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat stream video." },
      { status: 500 }
    );
  }
}

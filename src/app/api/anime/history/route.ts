import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  deleteAnimeWatchHistory,
  getAnimeHistory,
  listAnimeWatchHistory,
  upsertAnimeWatchHistory,
} from "@/lib/db/anime-repositories";

const historySchema = z.object({
  sourceId: z.string().min(1),
  animeId: z.string().min(1),
  animeTitle: z.string().min(1),
  coverUrl: z.string().default(""),
  episodeId: z.string().min(1),
  episodeTitle: z.string().min(1),
  episodeNumber: z.string().default(""),
});

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ history: [], authenticated: false });
  }

  const { searchParams } = new URL(request.url);
  const sourceId = searchParams.get("sourceId");
  const animeId = searchParams.get("animeId");

  if (sourceId && animeId) {
    const item = await getAnimeHistory(user.id, sourceId, animeId);
    return NextResponse.json({ item, authenticated: true });
  }

  return NextResponse.json({
    history: await listAnimeWatchHistory(user.id, 60),
    authenticated: true,
  });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ saved: false, authenticated: false });
  }

  try {
    const body = await request.json();
    const parsed = historySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Data riwayat anime tidak valid." }, { status: 400 });
    }

    const item = await upsertAnimeWatchHistory({
      userId: user.id,
      ...parsed.data,
    });
    return NextResponse.json({ saved: true, item });
  } catch {
    return NextResponse.json({ error: "Gagal menyimpan riwayat tonton." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const sourceId = searchParams.get("sourceId") || "";
  const animeId = searchParams.get("animeId") || "";
  if (!sourceId || !animeId) {
    return NextResponse.json(
      { error: "Parameter sourceId dan animeId wajib diisi." },
      { status: 400 }
    );
  }

  const deleted = await deleteAnimeWatchHistory(user.id, sourceId, animeId);
  return NextResponse.json({ deleted });
}

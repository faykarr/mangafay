import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  deleteAnimeWatchlist,
  listAnimeWatchlist,
  upsertAnimeWatchlist,
  type WatchlistStatus,
} from "@/lib/db/anime-repositories";

const watchlistSchema = z.object({
  sourceId: z.string().min(1),
  animeId: z.string().min(1),
  title: z.string().min(1),
  coverUrl: z.string().default(""),
  status: z.enum(["watching", "plan_to_watch", "completed"]).default("watching"),
});

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ watchlist: [], authenticated: false });
  }

  const { searchParams } = new URL(request.url);
  const rawStatus = searchParams.get("status");
  const status =
    rawStatus === "watching" || rawStatus === "plan_to_watch" || rawStatus === "completed"
      ? (rawStatus as WatchlistStatus)
      : undefined;

  return NextResponse.json({
    watchlist: await listAnimeWatchlist(user.id, status),
    authenticated: true,
  });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Silakan login terlebih dahulu untuk menyimpan Watchlist." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = watchlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Data watchlist tidak valid." }, { status: 400 });
    }

    const item = await upsertAnimeWatchlist({
      userId: user.id,
      ...parsed.data,
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Gagal menyimpan watchlist." }, { status: 500 });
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

  const deleted = await deleteAnimeWatchlist(user.id, sourceId, animeId);
  return NextResponse.json({ deleted });
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  deleteReadingHistory,
  getComicHistory,
  listReadingHistory,
  upsertReadingHistory,
} from "@/lib/db/repositories";

const historySchema = z.object({
  sourceId: z.string().min(1),
  comicId: z.string().min(1),
  comicTitle: z.string().min(1),
  coverUrl: z.string().default(""),
  chapterId: z.string().min(1),
  chapterTitle: z.string().min(1),
  chapterNumber: z.string().default(""),
  pageIndex: z.number().int().min(0).default(0),
  totalPages: z.number().int().min(1).default(1),
});

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ history: [], authenticated: false });
  }

  const { searchParams } = new URL(request.url);
  const sourceId = searchParams.get("sourceId");
  const comicId = searchParams.get("comicId");

  if (sourceId && comicId) {
    const item = await getComicHistory(user.id, sourceId, comicId);
    return NextResponse.json({ item, authenticated: true });
  }

  return NextResponse.json({
    history: await listReadingHistory(user.id, 60),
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
      return NextResponse.json({ error: "Data riwayat tidak valid." }, { status: 400 });
    }

    const item = await upsertReadingHistory({
      userId: user.id,
      ...parsed.data,
    });
    return NextResponse.json({ saved: true, item });
  } catch {
    return NextResponse.json({ error: "Gagal menyimpan riwayat baca." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const sourceId = searchParams.get("sourceId") || "";
  const comicId = searchParams.get("comicId") || "";
  if (!sourceId || !comicId) {
    return NextResponse.json({ error: "Parameter sourceId dan comicId wajib diisi." }, { status: 400 });
  }

  const deleted = await deleteReadingHistory(user.id, sourceId, comicId);
  return NextResponse.json({ deleted });
}

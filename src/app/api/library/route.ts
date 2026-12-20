import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  deleteBookmark,
  listBookmarks,
  upsertBookmark,
  type BookmarkStatus,
} from "@/lib/db/repositories";

const bookmarkSchema = z.object({
  sourceId: z.string().min(1),
  comicId: z.string().min(1),
  title: z.string().min(1),
  coverUrl: z.string().default(""),
  category: z.string().default("manga"),
  status: z.enum(["reading", "plan_to_read", "completed"]).default("reading"),
});

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ bookmarks: [], authenticated: false });
  }
  const { searchParams } = new URL(request.url);
  const rawStatus = searchParams.get("status");
  const status =
    rawStatus === "reading" || rawStatus === "plan_to_read" || rawStatus === "completed"
      ? (rawStatus as BookmarkStatus)
      : undefined;

  return NextResponse.json({
    bookmarks: await listBookmarks(user.id, status),
    authenticated: true,
  });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Silakan login terlebih dahulu untuk menyimpan ke Library." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const parsed = bookmarkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Data bookmark tidak valid." }, { status: 400 });
    }

    const bookmark = await upsertBookmark({
      userId: user.id,
      ...parsed.data,
    });
    return NextResponse.json({ bookmark }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Gagal menyimpan bookmark." }, { status: 500 });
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

  const deleted = await deleteBookmark(user.id, sourceId, comicId);
  return NextResponse.json({ deleted });
}

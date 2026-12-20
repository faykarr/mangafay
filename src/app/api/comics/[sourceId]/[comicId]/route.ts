import { NextRequest, NextResponse } from "next/server";
import { fetchComicDetail } from "@/lib/sources/registry";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sourceId: string; comicId: string }> }
) {
  const { sourceId, comicId } = await context.params;
  try {
    const detail = await fetchComicDetail(sourceId, decodeURIComponent(comicId));
    if (!detail) {
      return NextResponse.json(
        { error: "Komik tidak ditemukan atau sumber sedang tidak dapat diakses." },
        { status: 404 }
      );
    }
    return NextResponse.json({ comic: detail });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat detail komik." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { fetchChapterPages } from "@/lib/sources/registry";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sourceId: string; chapterId: string }> }
) {
  const { sourceId, chapterId } = await context.params;
  try {
    const pages = await fetchChapterPages(sourceId, decodeURIComponent(chapterId));
    if (!pages) {
      return NextResponse.json(
        { error: "Halaman chapter tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ chapter: pages });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat halaman chapter." },
      { status: 500 }
    );
  }
}

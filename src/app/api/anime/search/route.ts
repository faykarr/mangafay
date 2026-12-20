import { NextRequest, NextResponse } from "next/server";
import { searchAllAnimeSources } from "@/lib/anime/registry";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const sourceId = searchParams.get("source") || "all";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);

  if (!q) {
    return NextResponse.json({ items: [], sources: [] });
  }

  try {
    const result = await searchAllAnimeSources({ query: q, sourceId, page });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pencarian anime gagal." },
      { status: 500 }
    );
  }
}

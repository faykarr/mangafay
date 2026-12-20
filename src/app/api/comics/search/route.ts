import { NextRequest, NextResponse } from "next/server";
import { searchAllSources } from "@/lib/sources/registry";
import type { ExploreCategoryFilter } from "@/lib/sources/types";

export const maxDuration = 30;

const VALID_CATEGORIES = new Set(["all", "manga", "manhwa", "marvel"]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  const rawCat = searchParams.get("category") || "all";
  const category: ExploreCategoryFilter = VALID_CATEGORIES.has(rawCat)
    ? (rawCat as ExploreCategoryFilter)
    : "all";
  const sourceId = searchParams.get("source") || "all";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);

  if (!q) {
    return NextResponse.json({ items: [], sources: [] });
  }

  try {
    const result = await searchAllSources({
      query: q,
      category,
      sourceId,
      page,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pencarian gagal." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { testAnimeSourceHealth } from "@/lib/anime/registry";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const result = await testAnimeSourceHealth(id);
  return NextResponse.json({ result });
}

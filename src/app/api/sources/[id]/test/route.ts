import { NextRequest, NextResponse } from "next/server";
import { testSourceHealth } from "@/lib/sources/registry";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const result = await testSourceHealth(id);
  return NextResponse.json({ result });
}

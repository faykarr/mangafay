import { NextResponse } from "next/server";
import { getWeeklyAnimeSchedule } from "@/lib/anime/registry";

export async function GET() {
  try {
    const schedule = await getWeeklyAnimeSchedule();
    return NextResponse.json({ schedule });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat jadwal rilis anime." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  listAnimeSourceConfigs,
  updateAnimeSourceConfig,
} from "@/lib/db/anime-repositories";
import { isSafeRemoteUrl } from "@/lib/sources/http";

const updateSchema = z.object({
  id: z.string().min(1),
  baseUrl: z.string().url("Format URL tidak valid").optional(),
  enabled: z.boolean().optional(),
});

export async function GET() {
  return NextResponse.json({ sources: await listAnimeSourceConfigs() });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data sumber anime tidak valid." },
        { status: 400 }
      );
    }

    if (parsed.data.baseUrl && !isSafeRemoteUrl(parsed.data.baseUrl)) {
      return NextResponse.json(
        { error: "Base URL tidak diizinkan (harus URL publik http/https)." },
        { status: 400 }
      );
    }

    const updated = await updateAnimeSourceConfig(parsed.data.id, {
      baseUrl: parsed.data.baseUrl,
      enabled: parsed.data.enabled,
    });

    if (!updated) {
      return NextResponse.json({ error: "Sumber anime tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ source: updated });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui konfigurasi sumber anime." },
      { status: 500 }
    );
  }
}

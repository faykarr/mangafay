import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { listSourceConfigs, updateSourceConfig } from "@/lib/db/repositories";
import { isSafeRemoteUrl } from "@/lib/sources/http";

const updateSchema = z.object({
  id: z.string().min(1),
  baseUrl: z.string().url("Format URL tidak valid").optional(),
  enabled: z.boolean().optional(),
  language: z.enum(["id", "en"]).optional(),
});

export async function GET() {
  return NextResponse.json({ sources: await listSourceConfigs() });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data sumber tidak valid." },
        { status: 400 }
      );
    }

    if (parsed.data.baseUrl && !isSafeRemoteUrl(parsed.data.baseUrl)) {
      return NextResponse.json(
        { error: "Base URL tidak diizinkan (harus URL publik http/https)." },
        { status: 400 }
      );
    }

    const updated = await updateSourceConfig(parsed.data.id, {
      baseUrl: parsed.data.baseUrl,
      enabled: parsed.data.enabled,
      language: parsed.data.language,
    });

    if (!updated) {
      return NextResponse.json({ error: "Sumber tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({ source: updated });
  } catch {
    return NextResponse.json({ error: "Gagal memperbarui konfigurasi sumber." }, { status: 500 });
  }
}

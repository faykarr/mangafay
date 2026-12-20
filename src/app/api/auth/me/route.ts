import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { updateUserPreferences } from "@/lib/db/repositories";

const prefSchema = z.object({
  preferredTheme: z.string().min(1).max(32).optional(),
  readerSettings: z
    .object({
      mode: z.enum(["long-strip", "single-ltr", "single-rtl"]).optional(),
      fit: z.enum(["width", "height", "original"]).optional(),
      mangaDirection: z.enum(["rtl", "ltr"]).optional(),
      marvelDirection: z.enum(["ltr", "rtl"]).optional(),
    })
    .optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = prefSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Data preferensi tidak valid." }, { status: 400 });
    }

    const updated = await updateUserPreferences(user.id, parsed.data);
    return NextResponse.json({ user: updated });
  } catch {
    return NextResponse.json({ error: "Gagal menyimpan preferensi." }, { status: 500 });
  }
}

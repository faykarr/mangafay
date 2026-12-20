import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { findUserByEmailOrUsername, toPublicUser } from "@/lib/db/repositories";
import { createUserSession, verifyPassword } from "@/lib/auth/session";

const loginSchema = z.object({
  identifier: z.string().min(1, "Username atau email wajib diisi"),
  password: z.string().min(1, "Password wajib diisi"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data login tidak valid" },
        { status: 400 }
      );
    }

    const { identifier, password } = parsed.data;
    const record = await findUserByEmailOrUsername(identifier);
    if (!record || !verifyPassword(password, record.password_hash)) {
      return NextResponse.json(
        { error: "Username/email atau password salah." },
        { status: 401 }
      );
    }

    await createUserSession(record.id);
    return NextResponse.json({ user: toPublicUser(record) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal login." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createUser, findUserByEmailOrUsername } from "@/lib/db/repositories";
import { createUserSession, hashPassword } from "@/lib/auth/session";

const registerSchema = z.object({
  username: z
    .string()
    .min(3, "Username minimal 3 karakter")
    .max(30, "Username maksimal 30 karakter")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username hanya boleh huruf, angka, titik, underscore, atau strip"),
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(6, "Password minimal 6 karakter").max(100),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data registrasi tidak valid" },
        { status: 400 }
      );
    }

    const { username, email, password } = parsed.data;
    if (
      (await findUserByEmailOrUsername(email)) ||
      (await findUserByEmailOrUsername(username))
    ) {
      return NextResponse.json(
        { error: "Username atau email sudah terdaftar." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const user = await createUser({ username, email, passwordHash });
    await createUserSession(user.id);

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mendaftarkan akun." },
      { status: 500 }
    );
  }
}

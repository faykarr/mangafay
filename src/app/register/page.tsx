"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, UserPlus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser } = useApp();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Gagal mendaftar");
        return;
      }
      await refreshUser();
      router.push("/");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-8 card bg-base-200 border border-base-300 shadow-lg">
      <div className="card-body gap-4">
        <div className="text-center space-y-1">
          <BookOpen className="h-8 w-8 text-primary mx-auto" />
          <h1 className="text-2xl font-bold">Buat Akun MangaFay</h1>
          <p className="text-xs text-base-content/70">
            Gratis & bebas iklan selamanya. Simpan progres bacamu secara otomatis.
          </p>
        </div>

        {error && (
          <div role="alert" className="alert alert-error text-sm py-2">
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <fieldset className="fieldset">
            <legend className="fieldset-legend">Username</legend>
            <input
              type="text"
              required
              minLength={3}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="faykar_reader"
              className="input input-bordered w-full"
            />
          </fieldset>

          <fieldset className="fieldset">
            <legend className="fieldset-legend">Email</legend>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="kamu@email.com"
              className="input input-bordered w-full"
            />
          </fieldset>

          <fieldset className="fieldset">
            <legend className="fieldset-legend">Password</legend>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="input input-bordered w-full"
            />
          </fieldset>

          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary w-full gap-2 mt-2"
          >
            {submitting ? (
              <span className="loading loading-spinner loading-sm" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            Daftar
          </button>
        </form>

        <p className="text-center text-xs text-base-content/70">
          Sudah punya akun?{" "}
          <Link href="/login" className="link link-primary font-semibold">
            Masuk di sini
          </Link>
        </p>
      </div>
    </div>
  );
}

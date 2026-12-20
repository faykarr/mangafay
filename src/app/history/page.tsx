"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, History as HistoryIcon, Play, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ReadingHistoryRecord } from "@/lib/db/repositories";

export default function HistoryPage() {
  const { user, authLoading } = useApp();
  const [items, setItems] = useState<ReadingHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    setLoading(true);
    if (user) {
      fetch("/api/history")
        .then((r) => r.json())
        .then((data: { history?: ReadingHistoryRecord[] }) => {
          setItems(data.history || []);
        })
        .finally(() => setLoading(false));
    } else {
      try {
        const raw = window.localStorage.getItem("mangafay_guest_history");
        setItems(raw ? (JSON.parse(raw) as ReadingHistoryRecord[]) : []);
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    }
  }, [user, authLoading]);

  const handleRemove = async (sourceId: string, comicId: string) => {
    if (user) {
      await fetch(
        `/api/history?sourceId=${encodeURIComponent(
          sourceId
        )}&comicId=${encodeURIComponent(comicId)}`,
        { method: "DELETE" }
      );
    } else {
      const next = items.filter(
        (i) => !(i.sourceId === sourceId && i.comicId === comicId)
      );
      window.localStorage.setItem("mangafay_guest_history", JSON.stringify(next));
    }
    setItems((prev) =>
      prev.filter((i) => !(i.sourceId === sourceId && i.comicId === comicId))
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <HistoryIcon className="h-6 w-6 text-primary" />
            Riwayat Baca
          </h1>
          <p className="text-sm text-base-content/70">
            {user
              ? "Tersinkronisasi otomatis ke akunmu."
              : "Tersimpan lokal di browser ini (login untuk sinkronisasi antar perangkat)."}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-24 w-full rounded-box" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-3">
          <BookOpen className="h-10 w-10 mx-auto opacity-40" />
          <p className="text-sm text-base-content/70">
            Belum ada riwayat baca. Mulai baca manga atau komik Marvel favoritmu!
          </p>
          <Link href="/" className="btn btn-sm btn-primary">
            Jelajah Komik
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((h) => {
            const pct = Math.min(
              100,
              Math.round(((h.pageIndex + 1) / Math.max(1, h.totalPages)) * 100)
            );
            return (
              <div
                key={`${h.sourceId}-${h.comicId}`}
                className="card card-side card-sm bg-base-200 border border-base-300 overflow-hidden"
              >
                <figure className="w-20 sm:w-24 shrink-0 bg-base-300">
                  {h.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={h.coverUrl}
                      alt={h.comicTitle}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center opacity-40">
                      <BookOpen className="h-6 w-6" />
                    </div>
                  )}
                </figure>
                <div className="card-body p-3 sm:p-4 justify-between gap-2 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/comic/${encodeURIComponent(
                          h.sourceId
                        )}/${encodeURIComponent(h.comicId)}`}
                        className="font-bold text-sm sm:text-base hover:text-primary line-clamp-1"
                      >
                        {h.comicTitle}
                      </Link>
                      <p className="text-xs text-base-content/70 line-clamp-1">
                        {h.chapterTitle} • Halaman {h.pageIndex + 1} dari {h.totalPages}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(h.sourceId, h.comicId)}
                      className="btn btn-ghost btn-xs btn-square text-error shrink-0"
                      title="Hapus Riwayat"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 max-w-sm">
                      <progress
                        className="progress progress-primary h-2 flex-1"
                        value={pct}
                        max={100}
                      />
                      <span className="text-xs text-base-content/60 w-9">
                        {pct}%
                      </span>
                    </div>

                    <Link
                      href={`/read/${encodeURIComponent(
                        h.sourceId
                      )}/${encodeURIComponent(h.comicId)}/${encodeURIComponent(
                        h.chapterId
                      )}?page=${h.pageIndex}`}
                      className="btn btn-primary btn-xs sm:btn-sm gap-1 w-fit"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Lanjut Baca
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

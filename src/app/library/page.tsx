"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { BookOpen, Library as LibraryIcon, LogIn, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BookmarkRecord, BookmarkStatus } from "@/lib/db/repositories";

const TABS: Array<{ id: "all" | BookmarkStatus; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "reading", label: "Sedang Dibaca" },
  { id: "plan_to_read", label: "Rencana Baca" },
  { id: "completed", label: "Selesai" },
];

export default function LibraryPage() {
  const { user, authLoading } = useApp();
  const [activeTab, setActiveTab] = useState<"all" | BookmarkStatus>("all");
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLibrary = useCallback(async () => {
    if (!user) {
      setBookmarks([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const url =
        activeTab === "all" ? "/api/library" : `/api/library?status=${activeTab}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = (await res.json()) as { bookmarks: BookmarkRecord[] };
        setBookmarks(data.bookmarks || []);
      }
    } finally {
      setLoading(false);
    }
  }, [user, activeTab]);

  useEffect(() => {
    if (!authLoading) {
      loadLibrary();
    }
  }, [authLoading, loadLibrary]);

  const handleDelete = async (sourceId: string, comicId: string) => {
    await fetch(
      `/api/library?sourceId=${encodeURIComponent(
        sourceId
      )}&comicId=${encodeURIComponent(comicId)}`,
      { method: "DELETE" }
    );
    setBookmarks((prev) =>
      prev.filter((b) => !(b.sourceId === sourceId && b.comicId === comicId))
    );
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-lg mx-auto my-12 card bg-base-200 border border-base-300">
        <div className="card-body items-center text-center gap-3">
          <LibraryIcon className="h-12 w-12 text-primary opacity-80" />
          <h1 className="card-title text-xl">Masuk untuk Sinkronisasi Library</h1>
          <p className="text-sm text-base-content/70">
            Kamu tetap bisa membaca semua manga & komik secara gratis tanpa login. Masuk atau daftar akun jika ingin menyimpan koleksi Library antar perangkat.
          </p>
          <div className="card-actions pt-2">
            <Link href="/login" className="btn btn-primary gap-2">
              <LogIn className="h-4 w-4" />
              Masuk / Daftar
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <LibraryIcon className="h-6 w-6 text-primary" />
            Library Saya
          </h1>
          <p className="text-sm text-base-content/70">
            Koleksi manga & komik Marvel yang kamu simpan.
          </p>
        </div>

        <div role="tablist" className="tabs tabs-box bg-base-200 p-1 w-fit">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              onClick={() => setActiveTab(t.id)}
              className={`tab tab-sm ${
                activeTab === t.id ? "tab-active font-semibold" : ""
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton aspect-[2/3] w-full rounded-box" />
          ))}
        </div>
      ) : bookmarks.length === 0 ? (
        <div className="rounded-box bg-base-200 border border-base-300 p-10 text-center space-y-3">
          <BookOpen className="h-10 w-10 mx-auto opacity-40" />
          <p className="text-sm text-base-content/70">
            Belum ada komik di kategori ini.
          </p>
          <Link href="/" className="btn btn-sm btn-primary">
            Jelajah Komik
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {bookmarks.map((item) => (
            <div
              key={item.id}
              className="card card-sm bg-base-200 border border-base-300 overflow-hidden"
            >
              <Link
                href={`/comic/${encodeURIComponent(
                  item.sourceId
                )}/${encodeURIComponent(item.comicId)}`}
                className="block"
              >
                <figure className="relative aspect-[2/3] bg-base-300">
                  {item.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center opacity-40">
                      <BookOpen className="h-10 w-10" />
                    </div>
                  )}
                  <span className="badge badge-xs badge-primary absolute top-2 left-2 capitalize">
                    {item.category}
                  </span>
                </figure>
              </Link>
              <div className="card-body p-3 gap-2">
                <Link
                  href={`/comic/${encodeURIComponent(
                    item.sourceId
                  )}/${encodeURIComponent(item.comicId)}`}
                  className="font-semibold text-sm line-clamp-2 hover:text-primary"
                >
                  {item.title}
                </Link>
                <div className="flex items-center justify-between pt-1">
                  <span className="badge badge-ghost badge-xs">
                    {item.status.replace("_", " ")}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.sourceId, item.comicId)}
                    className="btn btn-ghost btn-xs btn-square text-error"
                    title="Hapus dari Library"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

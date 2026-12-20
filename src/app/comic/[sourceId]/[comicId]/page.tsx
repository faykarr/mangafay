"use client";

import { useEffect, useState, useMemo, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Play,
  Search,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ComicDetail } from "@/lib/sources/types";
import type {
  BookmarkRecord,
  BookmarkStatus,
  ReadingHistoryRecord,
} from "@/lib/db/repositories";

const STATUS_LABELS: Record<BookmarkStatus, string> = {
  reading: "Sedang Dibaca",
  plan_to_read: "Rencana Baca",
  completed: "Selesai",
};

function formatChapterDate(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Only format with Date if it looks like an ISO timestamp or YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
  }

  return trimmed;
}

export default function ComicDetailPage({
  params,
}: {
  params: Promise<{ sourceId: string; comicId: string }>;
}) {
  const { sourceId, comicId } = use(params);
  const { user } = useApp();

  const [comic, setComic] = useState<ComicDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chapterQuery, setChapterQuery] = useState("");
  const [ascending, setAscending] = useState(false);

  const [bookmark, setBookmark] = useState<BookmarkRecord | null>(null);
  const [historyItem, setHistoryItem] = useState<ReadingHistoryRecord | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2800);
  };

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(
      `/api/comics/${encodeURIComponent(sourceId)}/${encodeURIComponent(comicId)}`
    )
      .then(async (res) => {
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(d.error || "Gagal memuat detail komik");
        }
        return res.json() as Promise<{ comic: ComicDetail }>;
      })
      .then((data) => setComic(data.comic))
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Gagal memuat komik")
      )
      .finally(() => setLoading(false));
  }, [sourceId, comicId]);

  useEffect(() => {
    if (!user) return;
    fetch("/api/library")
      .then((r) => r.json())
      .then((data: { bookmarks?: BookmarkRecord[] }) => {
        const found = (data.bookmarks || []).find(
          (b) => b.sourceId === sourceId && b.comicId === decodeURIComponent(comicId)
        );
        setBookmark(found || null);
      })
      .catch(() => {});

    fetch(
      `/api/history?sourceId=${encodeURIComponent(sourceId)}&comicId=${encodeURIComponent(
        decodeURIComponent(comicId)
      )}`
    )
      .then((r) => r.json())
      .then((data: { item?: ReadingHistoryRecord | null }) => {
        setHistoryItem(data.item || null);
      })
      .catch(() => {});
  }, [user, sourceId, comicId]);

  const filteredChapters = useMemo(() => {
    if (!comic) return [];
    const q = chapterQuery.trim().toLowerCase();
    const list = q
      ? comic.chapters.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.chapterNumber.toLowerCase().includes(q)
        )
      : [...comic.chapters];
    return ascending ? [...list].reverse() : list;
  }, [comic, chapterQuery, ascending]);

  const handleSaveBookmark = async (status: BookmarkStatus) => {
    if (!comic) return;
    if (!user) {
      showToast("Silakan login untuk menyimpan ke Library.");
      return;
    }

    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceId: comic.sourceId,
        comicId: comic.id,
        title: comic.title,
        coverUrl: comic.coverUrl,
        category: comic.category,
        status,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as { bookmark: BookmarkRecord };
      setBookmark(data.bookmark);
      showToast(`Disimpan ke Library (${STATUS_LABELS[status]})`);
    }
  };

  const handleRemoveBookmark = async () => {
    if (!comic || !user) return;
    const res = await fetch(
      `/api/library?sourceId=${encodeURIComponent(
        comic.sourceId
      )}&comicId=${encodeURIComponent(comic.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setBookmark(null);
      showToast("Dihapus dari Library");
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row gap-6">
          <div className="skeleton w-48 h-72 rounded-box shrink-0" />
          <div className="flex-1 space-y-3">
            <div className="skeleton h-8 w-2/3" />
            <div className="skeleton h-4 w-1/3" />
            <div className="skeleton h-24 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !comic) {
    return (
      <div className="space-y-4">
        <Link href="/" className="btn btn-ghost btn-sm gap-1">
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </Link>
        <div role="alert" className="alert alert-error">
          <span>{error || "Komik tidak ditemukan."}</span>
        </div>
      </div>
    );
  }

  const firstChapter = comic.chapters[comic.chapters.length - 1];
  const resumeHref = historyItem
    ? `/read/${encodeURIComponent(comic.sourceId)}/${encodeURIComponent(
        comic.id
      )}/${encodeURIComponent(historyItem.chapterId)}?page=${historyItem.pageIndex}`
    : firstChapter
    ? `/read/${encodeURIComponent(comic.sourceId)}/${encodeURIComponent(
        comic.id
      )}/${encodeURIComponent(firstChapter.id)}`
    : null;

  return (
    <div className="space-y-6">
      <Link href="/" className="btn btn-ghost btn-sm gap-1.5">
        <ArrowLeft className="h-4 w-4" />
        Kembali ke Jelajah
      </Link>

      {/* Comic Header Card */}
      <div className="card md:card-side bg-base-200 border border-base-300 overflow-visible">
        <figure className="w-full md:w-56 shrink-0 bg-base-300 aspect-[2/3] md:aspect-auto rounded-t-box md:rounded-l-box md:rounded-tr-none overflow-hidden">
          {comic.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={comic.coverUrl}
              alt={comic.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full min-h-64 flex items-center justify-center opacity-40">
              <BookOpen className="h-12 w-12" />
            </div>
          )}
        </figure>

        <div className="card-body gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`badge badge-sm ${
                comic.language.toUpperCase() === "ID"
                  ? "badge-success"
                  : "badge-warning"
              }`}
            >
              Bahasa: {comic.language.toUpperCase()}
            </span>
            <span className="badge badge-sm badge-neutral capitalize">
              {comic.category}
            </span>
            <span className="badge badge-sm badge-outline">
              {comic.sourceName}
            </span>
            {comic.status && (
              <span className="badge badge-sm badge-ghost capitalize">
                {comic.status}
              </span>
            )}
          </div>

          <h1 className="card-title text-2xl sm:text-3xl">{comic.title}</h1>

          {comic.author && (
            <p className="text-xs text-base-content/70">
              Penulis / Studio: <span className="font-medium">{comic.author}</span>
            </p>
          )}

          {comic.description && (
            <p className="text-sm text-base-content/80 leading-relaxed whitespace-pre-line line-clamp-6">
              {comic.description}
            </p>
          )}

          {comic.genres.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {comic.genres.map((g) => (
                <span key={g} className="badge badge-soft badge-xs sm:badge-sm">
                  {g}
                </span>
              ))}
            </div>
          )}

          <div className="card-actions pt-2 flex-wrap">
            {resumeHref && (
              <Link href={resumeHref} className="btn btn-primary gap-2">
                <Play className="h-4 w-4" />
                {historyItem
                  ? `Lanjut: ${historyItem.chapterTitle} (Hal. ${historyItem.pageIndex + 1})`
                  : "Mulai Baca"}
              </Link>
            )}

            <div className="dropdown">
              <div
                tabIndex={0}
                role="button"
                className={`btn gap-2 ${
                  bookmark ? "btn-secondary" : "btn-outline"
                }`}
              >
                {bookmark ? (
                  <>
                    <BookmarkCheck className="h-4 w-4" />
                    {STATUS_LABELS[bookmark.status]}
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" />
                    Simpan ke Library
                  </>
                )}
              </div>
              <ul
                tabIndex={0}
                className="dropdown-content menu bg-base-100 rounded-box z-30 w-52 p-2 shadow-xl border border-base-300 mt-1"
              >
                {(["reading", "plan_to_read", "completed"] as BookmarkStatus[]).map(
                  (st) => (
                    <li key={st}>
                      <button type="button" onClick={() => handleSaveBookmark(st)}>
                        {STATUS_LABELS[st]}
                      </button>
                    </li>
                  )
                )}
                {bookmark && (
                  <li>
                    <button
                      type="button"
                      onClick={handleRemoveBookmark}
                      className="text-error"
                    >
                      <Trash2 className="h-4 w-4" />
                      Hapus dari Library
                    </button>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Chapter List */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-xl font-bold">
            Daftar Chapter ({comic.chapters.length})
          </h2>
          <div className="flex items-center gap-2">
            <label className="input input-sm input-bordered flex items-center gap-2">
              <Search className="h-3.5 w-3.5 opacity-60" />
              <input
                type="search"
                placeholder="Cari chapter..."
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                className="grow text-xs"
              />
            </label>
            <button
              type="button"
              onClick={() => setAscending((prev) => !prev)}
              className="btn btn-sm btn-ghost border border-base-300 gap-1"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {ascending ? "Terlama" : "Terbaru"}
            </button>
          </div>
        </div>

        {filteredChapters.length === 0 ? (
          <div className="rounded-box bg-base-200 p-8 text-center text-sm text-base-content/60">
            Belum ada chapter yang tersedia untuk komik ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {filteredChapters.map((ch) => {
              const isLastRead = historyItem?.chapterId === ch.id;
              return (
                <Link
                  key={ch.id}
                  href={`/read/${encodeURIComponent(
                    comic.sourceId
                  )}/${encodeURIComponent(comic.id)}/${encodeURIComponent(ch.id)}`}
                  className={`flex items-center justify-between gap-3 p-3 rounded-box border transition-colors ${
                    isLastRead
                      ? "bg-primary/10 border-primary/50"
                      : "bg-base-200 border-base-300 hover:border-primary/50"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{ch.title}</p>
                    <div className="flex items-center gap-2 text-[11px] text-base-content/60 mt-0.5">
                      <span
                        className={`badge badge-xs ${
                          ch.language === "ID" ? "badge-success" : "badge-warning"
                        }`}
                      >
                        {ch.language}
                      </span>
                      {ch.scanlationGroup && (
                        <span className="truncate">{ch.scanlationGroup}</span>
                      )}
                      {ch.publishedAt && (
                        <span>{formatChapterDate(ch.publishedAt)}</span>
                      )}
                    </div>
                  </div>
                  {isLastRead && (
                    <span className="badge badge-primary badge-xs shrink-0">
                      Terakhir
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {toastMsg && (
        <div className="toast toast-end toast-bottom z-50">
          <div className="alert alert-info shadow-lg text-sm">
            <span>{toastMsg}</span>
          </div>
        </div>
      )}
    </div>
  );
}

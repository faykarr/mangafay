"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Maximize2,
  Minimize2,
  ScrollText,
  Settings2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ChapterPages, ComicDetail } from "@/lib/sources/types";
import type { ReadingHistoryRecord } from "@/lib/db/repositories";

type ReaderMode = "long-strip" | "single-ltr" | "single-rtl";
type FitMode = "width" | "height" | "original";

interface ComicReaderProps {
  sourceId: string;
  comicId: string;
  chapterId: string;
}

export function ComicReader({ sourceId, comicId, chapterId }: ComicReaderProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useApp();

  const initialPage = Math.max(0, Number(searchParams.get("page") || "0") || 0);

  const [comic, setComic] = useState<ComicDetail | null>(null);
  const [chapter, setChapter] = useState<ChapterPages | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<ReaderMode>("long-strip");
  const [fit, setFit] = useState<FitMode>("width");
  const [zoom, setZoom] = useState<number>(100);
  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const [showHud, setShowHud] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const decodedComicId = decodeURIComponent(comicId);
  const decodedChapterId = decodeURIComponent(chapterId);

  // Load chapter pages and comic metadata in parallel
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([
      fetch(
        `/api/comics/${encodeURIComponent(sourceId)}/chapter/${encodeURIComponent(
          decodedChapterId
        )}`
      ).then(async (r) => {
        if (!r.ok) {
          const d = (await r.json().catch(() => ({}))) as { error?: string };
          throw new Error(d.error || "Gagal memuat halaman chapter");
        }
        return r.json() as Promise<{ chapter: ChapterPages }>;
      }),
      fetch(
        `/api/comics/${encodeURIComponent(sourceId)}/${encodeURIComponent(
          decodedComicId
        )}`
      )
        .then((r) => (r.ok ? (r.json() as Promise<{ comic: ComicDetail }>) : null))
        .catch(() => null),
    ])
      .then(([chapData, comicData]) => {
        if (cancelled) return;
        setChapter(chapData.chapter);
        if (comicData?.comic) {
          setComic(comicData.comic);
          // Default smart reading mode based on category if user hasn't picked one in session
          const savedMode = window.localStorage.getItem("mangafay_reader_mode") as ReaderMode | null;
          if (savedMode) {
            setMode(savedMode);
          } else if (comicData.comic.category === "marvel" || comicData.comic.category === "western") {
            setMode("single-ltr");
          } else {
            setMode("long-strip");
          }
        }
        const safePage = Math.min(
          initialPage,
          Math.max(0, chapData.chapter.pages.length - 1)
        );
        setCurrentPage(safePage);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Gagal memuat chapter");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sourceId, decodedComicId, decodedChapterId, initialPage]);

  // Preload next 3 pages
  useEffect(() => {
    if (!chapter) return;
    for (let i = 1; i <= 3; i++) {
      const idx = currentPage + i;
      if (idx < chapter.pages.length) {
        const img = new window.Image();
        img.src = chapter.pages[idx];
      }
    }
  }, [chapter, currentPage]);

  // Determine prev / next chapter
  const { currentChapterMeta, prevChapter, nextChapter } = useMemo(() => {
    if (!comic || comic.chapters.length === 0) {
      return { currentChapterMeta: null, prevChapter: null, nextChapter: null };
    }
    const idx = comic.chapters.findIndex((c) => c.id === decodedChapterId);
    if (idx === -1) {
      return { currentChapterMeta: null, prevChapter: null, nextChapter: null };
    }
    // Chapters are usually sorted newest-first (index 0 is newest)
    return {
      currentChapterMeta: comic.chapters[idx],
      nextChapter: idx > 0 ? comic.chapters[idx - 1] : null,
      prevChapter: idx < comic.chapters.length - 1 ? comic.chapters[idx + 1] : null,
    };
  }, [comic, decodedChapterId]);

  // Save reading progress (debounced)
  useEffect(() => {
    if (!chapter || chapter.pages.length === 0) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      const payload = {
        sourceId,
        comicId: decodedComicId,
        comicTitle: comic?.title || chapter.title || "Komik",
        coverUrl: comic?.coverUrl || "",
        chapterId: decodedChapterId,
        chapterTitle: currentChapterMeta?.title || chapter.title || "Chapter",
        chapterNumber: currentChapterMeta?.chapterNumber || "",
        pageIndex: currentPage,
        totalPages: chapter.pages.length,
      };

      if (user) {
        fetch("/api/history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {});
      } else {
        try {
          const raw = window.localStorage.getItem("mangafay_guest_history");
          const existing: ReadingHistoryRecord[] = raw ? JSON.parse(raw) : [];
          const filtered = existing.filter(
            (item) => !(item.sourceId === sourceId && item.comicId === decodedComicId)
          );
          const nextList: ReadingHistoryRecord[] = [
            {
              id: `${sourceId}-${decodedComicId}`,
              userId: "guest",
              ...payload,
              updatedAt: new Date().toISOString(),
            },
            ...filtered,
          ].slice(0, 30);
          window.localStorage.setItem(
            "mangafay_guest_history",
            JSON.stringify(nextList)
          );
        } catch {
          // ignore localStorage errors
        }
      }
    }, 600);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [
    chapter,
    comic,
    currentChapterMeta,
    currentPage,
    decodedChapterId,
    decodedComicId,
    sourceId,
    user,
  ]);

  // Track visible page in long-strip mode
  useEffect(() => {
    if (mode !== "long-strip" || !chapter) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-page-index"));
            if (!Number.isNaN(idx)) {
              setCurrentPage(idx);
            }
          }
        }
      },
      { threshold: 0.4 }
    );

    pageRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [mode, chapter]);

  const totalPages = chapter?.pages.length || 0;

  const goToChapter = useCallback(
    (targetChapterId: string) => {
      router.push(
        `/read/${encodeURIComponent(sourceId)}/${encodeURIComponent(
          decodedComicId
        )}/${encodeURIComponent(targetChapterId)}`
      );
    },
    [router, sourceId, decodedComicId]
  );

  const goNextPage = useCallback(() => {
    if (currentPage < totalPages - 1) {
      setCurrentPage((p) => p + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (nextChapter) {
      goToChapter(nextChapter.id);
    }
  }, [currentPage, totalPages, nextChapter, goToChapter]);

  const goPrevPage = useCallback(() => {
    if (currentPage > 0) {
      setCurrentPage((p) => p - 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (prevChapter) {
      goToChapter(prevChapter.id);
    }
  }, [currentPage, prevChapter, goToChapter]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (mode === "long-strip") return;
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        if (mode === "single-rtl") goPrevPage();
        else goNextPage();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (mode === "single-rtl") goNextPage();
        else goPrevPage();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, goNextPage, goPrevPage]);

  const handleModeChange = (nextMode: ReaderMode) => {
    setMode(nextMode);
    window.localStorage.setItem("mangafay_reader_mode", nextMode);
  };

  const imageStyle = useMemo(() => {
    if (fit === "height") {
      return { maxHeight: `${zoom}vh`, width: "auto" };
    }
    if (fit === "original") {
      return { width: "auto", maxWidth: "none" };
    }
    // fit-width
    return { width: `${Math.min(100, zoom)}%`, maxWidth: `${Math.round(920 * (zoom / 100))}px` };
  }, [fit, zoom]);

  if (loading) {
    return (
      <div className="min-h-screen bg-base-100 flex flex-col items-center justify-center gap-3">
        <span className="loading loading-spinner loading-lg text-primary" />
        <p className="text-sm text-base-content/70">Memuat halaman bebas iklan...</p>
      </div>
    );
  }

  if (error || !chapter) {
    return (
      <div className="min-h-screen bg-base-100 p-6 flex flex-col items-center justify-center gap-4">
        <div role="alert" className="alert alert-error max-w-md">
          <span>{error || "Chapter tidak dapat dimuat."}</span>
        </div>
        <Link
          href={`/comic/${encodeURIComponent(sourceId)}/${encodeURIComponent(
            decodedComicId
          )}`}
          className="btn btn-primary btn-sm"
        >
          Kembali ke Detail Komik
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base-100 text-base-content select-none relative">
      {/* Top Floating HUD */}
      <header
        className={`fixed top-0 inset-x-0 z-40 bg-base-200/95 backdrop-blur border-b border-base-300 transition-transform duration-200 ${
          showHud ? "translate-y-0" : "-translate-y-full"
        }`}
      >
        <div className="max-w-6xl mx-auto px-3 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href={`/comic/${encodeURIComponent(sourceId)}/${encodeURIComponent(
                decodedComicId
              )}`}
              className="btn btn-ghost btn-sm btn-square"
              title="Kembali ke Detail Komik"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate">
                {comic?.title || "MangaFay Reader"}
              </p>
              <p className="text-xs text-base-content/60 truncate">
                {currentChapterMeta?.title || chapter.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="badge badge-sm badge-neutral">
              {currentPage + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              className={`btn btn-sm gap-1 ${
                showSettings ? "btn-primary" : "btn-ghost"
              }`}
              title="Pengaturan Reader"
            >
              <Settings2 className="h-4 w-4" />
              <span className="hidden sm:inline text-xs">Pengaturan</span>
            </button>
          </div>
        </div>

        {/* Settings Drawer Bar */}
        {showSettings && (
          <div className="border-t border-base-300 bg-base-200 px-4 py-3">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-base-content/70">
                  Mode Baca:
                </span>
                <div className="join">
                  <button
                    type="button"
                    onClick={() => handleModeChange("long-strip")}
                    className={`btn btn-xs sm:btn-sm join-item gap-1 ${
                      mode === "long-strip" ? "btn-primary" : "btn-ghost bg-base-300"
                    }`}
                  >
                    <ScrollText className="h-3.5 w-3.5" />
                    Long Strip
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange("single-ltr")}
                    className={`btn btn-xs sm:btn-sm join-item gap-1 ${
                      mode === "single-ltr" ? "btn-primary" : "btn-ghost bg-base-300"
                    }`}
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    Single LTR (Marvel)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange("single-rtl")}
                    className={`btn btn-xs sm:btn-sm join-item gap-1 ${
                      mode === "single-rtl" ? "btn-primary" : "btn-ghost bg-base-300"
                    }`}
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    Single RTL (Manga)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-base-content/70">
                  Ukuran:
                </span>
                <div className="join">
                  <button
                    type="button"
                    onClick={() => setFit("width")}
                    className={`btn btn-xs join-item ${
                      fit === "width" ? "btn-secondary" : "btn-ghost bg-base-300"
                    }`}
                  >
                    <Maximize2 className="h-3 w-3" /> Fit Lebar
                  </button>
                  <button
                    type="button"
                    onClick={() => setFit("height")}
                    className={`btn btn-xs join-item ${
                      fit === "height" ? "btn-secondary" : "btn-ghost bg-base-300"
                    }`}
                  >
                    <Minimize2 className="h-3 w-3" /> Fit Tinggi
                  </button>
                  <button
                    type="button"
                    onClick={() => setFit("original")}
                    className={`btn btn-xs join-item ${
                      fit === "original" ? "btn-secondary" : "btn-ghost bg-base-300"
                    }`}
                  >
                    Asli
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(50, z - 10))}
                    className="btn btn-xs btn-ghost btn-square"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="text-xs w-10 text-center">{zoom}%</span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(180, z + 10))}
                    className="btn btn-xs btn-ghost btn-square"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Reader Content */}
      <main
        className={`pt-14 pb-20 min-h-screen flex flex-col items-center ${
          mode !== "long-strip" ? "justify-center" : ""
        }`}
      >
        {mode === "long-strip" ? (
          <div
            className="w-full flex flex-col items-center gap-1 px-1 sm:px-4 cursor-pointer"
            onClick={() => setShowHud((s) => !s)}
          >
            {chapter.pages.map((src, idx) => (
              <div
                key={`${idx}-${src}`}
                ref={(el) => {
                  pageRefs.current[idx] = el;
                }}
                data-page-index={idx}
                className="w-full flex justify-center"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`Halaman ${idx + 1}`}
                  loading={idx < 3 ? "eager" : "lazy"}
                  style={imageStyle}
                  className="object-contain bg-base-300/40"
                />
              </div>
            ))}

            {/* End of chapter navigation */}
            <div
              className="w-full max-w-xl my-8 p-5 rounded-box bg-base-200 border border-base-300 flex flex-col items-center gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              <p className="text-sm font-semibold">Akhir Chapter</p>
              <div className="flex flex-wrap justify-center gap-2">
                {prevChapter && (
                  <button
                    type="button"
                    onClick={() => goToChapter(prevChapter.id)}
                    className="btn btn-sm btn-outline gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Chapter Sebelumnya
                  </button>
                )}
                {nextChapter && (
                  <button
                    type="button"
                    onClick={() => goToChapter(nextChapter.id)}
                    className="btn btn-sm btn-primary gap-1"
                  >
                    Chapter Berikutnya
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Single Page Mode (LTR or RTL) with tap zones */
          <div className="relative w-full flex-1 flex items-center justify-center px-2">
            {/* Left tap zone */}
            <button
              type="button"
              aria-label={mode === "single-rtl" ? "Halaman Berikutnya" : "Halaman Sebelumnya"}
              onClick={() => (mode === "single-rtl" ? goNextPage() : goPrevPage())}
              className="fixed inset-y-16 left-0 w-1/4 z-20 cursor-pointer opacity-0"
            />
            {/* Center tap zone (toggle HUD) */}
            <button
              type="button"
              aria-label="Tampilkan/Sembunyikan Navigasi"
              onClick={() => setShowHud((s) => !s)}
              className="fixed inset-y-16 left-1/4 right-1/4 z-20 cursor-pointer opacity-0"
            />
            {/* Right tap zone */}
            <button
              type="button"
              aria-label={mode === "single-rtl" ? "Halaman Sebelumnya" : "Halaman Berikutnya"}
              onClick={() => (mode === "single-rtl" ? goPrevPage() : goNextPage())}
              className="fixed inset-y-16 right-0 w-1/4 z-20 cursor-pointer opacity-0"
            />

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={chapter.pages[currentPage]}
              alt={`Halaman ${currentPage + 1}`}
              style={imageStyle}
              className="object-contain mx-auto shadow-lg"
            />
          </div>
        )}
      </main>

      {/* Bottom Floating HUD */}
      <footer
        className={`fixed bottom-0 inset-x-0 z-40 bg-base-200/95 backdrop-blur border-t border-base-300 transition-transform duration-200 ${
          showHud ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="max-w-6xl mx-auto px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!prevChapter}
              onClick={() => prevChapter && goToChapter(prevChapter.id)}
              className="btn btn-xs sm:btn-sm btn-ghost border border-base-300 gap-1"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Prev Ch</span>
            </button>
            <button
              type="button"
              disabled={!nextChapter}
              onClick={() => nextChapter && goToChapter(nextChapter.id)}
              className="btn btn-xs sm:btn-sm btn-primary gap-1"
            >
              <span className="hidden sm:inline">Next Ch</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Page Slider */}
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <span className="text-xs w-8 text-right">{currentPage + 1}</span>
            <input
              type="range"
              min={0}
              max={Math.max(0, totalPages - 1)}
              value={currentPage}
              onChange={(e) => {
                const idx = Number(e.target.value);
                setCurrentPage(idx);
                if (mode === "long-strip") {
                  pageRefs.current[idx]?.scrollIntoView({ behavior: "smooth" });
                }
              }}
              className="range range-xs range-primary flex-1"
            />
            <span className="text-xs w-8">{totalPages}</span>
          </div>

          {mode !== "long-strip" && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goPrevPage}
                className="btn btn-xs sm:btn-sm btn-ghost btn-square"
                title="Halaman Sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goNextPage}
                className="btn btn-xs sm:btn-sm btn-ghost btn-square"
                title="Halaman Berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

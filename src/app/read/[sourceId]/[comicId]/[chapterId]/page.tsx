import { Suspense } from "react";
import { ComicReader } from "@/components/reader/ComicReader";

export default async function ReadChapterPage({
  params,
}: {
  params: Promise<{ sourceId: string; comicId: string; chapterId: string }>;
}) {
  const { sourceId, comicId, chapterId } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <span className="loading loading-spinner loading-lg text-primary" />
        </div>
      }
    >
      <ComicReader
        sourceId={sourceId}
        comicId={comicId}
        chapterId={chapterId}
      />
    </Suspense>
  );
}

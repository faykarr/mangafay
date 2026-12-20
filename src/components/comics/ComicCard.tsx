"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import type { ComicSummary } from "@/lib/sources/types";

export function ComicCard({ comic }: { comic: ComicSummary }) {
  const [imgError, setImgError] = useState(false);

  const href = `/comic/${encodeURIComponent(comic.sourceId)}/${encodeURIComponent(comic.id)}`;
  const isIndo = comic.language.toUpperCase() === "ID";

  return (
    <Link
      href={href}
      className="card card-sm bg-base-200 border border-base-300 hover:border-primary/60 transition-all hover:-translate-y-0.5 overflow-hidden group"
    >
      <figure className="relative aspect-[2/3] w-full bg-base-300 overflow-hidden">
        {comic.coverUrl && !imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={comic.coverUrl}
            alt={comic.title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-base-content/40 gap-2">
            <BookOpen className="h-10 w-10" />
            <span className="text-xs line-clamp-2">{comic.title}</span>
          </div>
        )}

        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          <span
            className={`badge badge-xs font-semibold ${
              isIndo ? "badge-success" : "badge-warning"
            }`}
          >
            {comic.language.toUpperCase()}
          </span>
          <span className="badge badge-xs badge-neutral capitalize">
            {comic.category}
          </span>
        </div>

        {comic.latestChapter && (
          <div className="absolute bottom-2 right-2">
            <span className="badge badge-xs bg-base-100/90 text-base-content border-0 shadow">
              {comic.latestChapter}
            </span>
          </div>
        )}
      </figure>

      <div className="card-body p-3 gap-1">
        <h3 className="card-title text-sm leading-snug line-clamp-2 group-hover:text-primary transition-colors">
          {comic.title}
        </h3>
        <p className="text-[11px] text-base-content/60 truncate">
          {comic.sourceName}
        </p>
      </div>
    </Link>
  );
}

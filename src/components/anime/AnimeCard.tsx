"use client";

import { useState } from "react";
import Link from "next/link";
import { PlayCircle, Tv } from "lucide-react";
import type { AnimeSummary } from "@/lib/anime/types";

export function AnimeCard({ anime }: { anime: AnimeSummary }) {
  const [imgError, setImgError] = useState(false);

  const href = anime.isEpisodeLink
    ? `/watch/${encodeURIComponent(anime.sourceId)}/${encodeURIComponent(
        anime.id
      )}/${encodeURIComponent(anime.id)}`
    : `/anime/${encodeURIComponent(anime.sourceId)}/${encodeURIComponent(anime.id)}`;

  return (
    <Link
      href={href}
      className="card card-sm bg-base-200 border border-base-300 hover:border-primary/60 transition-all hover:-translate-y-0.5 overflow-hidden group"
    >
      <figure className="relative aspect-[2/3] w-full bg-base-300 overflow-hidden">
        {anime.coverUrl && !imgError ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={anime.coverUrl}
            alt={anime.title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-base-content/40 gap-2">
            <Tv className="h-10 w-10" />
            <span className="text-xs line-clamp-2">{anime.title}</span>
          </div>
        )}

        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
          <PlayCircle className="h-12 w-12 text-white opacity-0 group-hover:opacity-95 transition-opacity drop-shadow" />
        </div>

        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          <span className="badge badge-xs badge-success font-semibold">
            Sub Indo
          </span>
          {anime.type && (
            <span className="badge badge-xs badge-neutral">{anime.type}</span>
          )}
        </div>

        {anime.latestEpisode && (
          <div className="absolute bottom-2 right-2">
            <span className="badge badge-xs bg-base-100/90 text-base-content border-0 shadow">
              {anime.latestEpisode}
            </span>
          </div>
        )}
      </figure>

      <div className="card-body p-3 gap-1">
        <h3 className="card-title text-sm leading-snug line-clamp-2 group-hover:text-primary transition-colors">
          {anime.title}
        </h3>
        <p className="text-[11px] text-base-content/60 truncate">
          {anime.sourceName}
        </p>
      </div>
    </Link>
  );
}

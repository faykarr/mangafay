import type { HealthCheckResult } from "@/lib/sources/types";

export type AnimeExploreMode = "ongoing" | "latest" | "popular";

export interface AnimeSummary {
  id: string;
  sourceId: string;
  sourceName: string;
  title: string;
  coverUrl: string;
  rawCoverUrl: string;
  language: string;
  latestEpisode?: string;
  status?: string;
  rating?: string;
  type?: string;
  isEpisodeLink?: boolean;
}

export interface AnimeEpisode {
  id: string;
  title: string;
  episodeNumber: string;
  publishedAt?: string;
}

export interface AnimeDetail extends AnimeSummary {
  description?: string;
  genres: string[];
  studio?: string;
  episodes: AnimeEpisode[];
}

export interface VideoMirror {
  id: string;
  label: string;
  quality?: string;
  url: string;
  type: "direct" | "embed";
}

export interface EpisodeStreamData {
  sourceId: string;
  episodeId: string;
  title: string;
  animeTitle?: string;
  animeId?: string;
  mirrors: VideoMirror[];
  prevEpisodeId?: string;
  nextEpisodeId?: string;
}

export interface ScheduleDay {
  dayKey: string;
  dayLabel: string;
  items: AnimeSummary[];
}

export interface AnimeSourceProvider {
  id: string;
  getOngoing(baseUrl: string, page?: number): Promise<AnimeSummary[]>;
  getLatest(baseUrl: string, page?: number): Promise<AnimeSummary[]>;
  getPopular(baseUrl: string, page?: number): Promise<AnimeSummary[]>;
  search(baseUrl: string, query: string, page?: number): Promise<AnimeSummary[]>;
  getSchedule?(baseUrl: string): Promise<ScheduleDay[]>;
  getAnimeDetail(baseUrl: string, animeId: string): Promise<AnimeDetail | null>;
  getEpisodeStreams(baseUrl: string, episodeId: string): Promise<EpisodeStreamData | null>;
  healthCheck(baseUrl: string): Promise<HealthCheckResult>;
}

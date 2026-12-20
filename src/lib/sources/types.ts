export type ComicCategory = "manga" | "manhwa" | "manhua" | "marvel" | "western";

export type ExploreCategoryFilter = "all" | "manga" | "manhwa" | "marvel";

export interface ComicSummary {
  id: string;
  sourceId: string;
  sourceName: string;
  title: string;
  coverUrl: string;
  rawCoverUrl: string;
  category: ComicCategory;
  language: string;
  latestChapter?: string;
  status?: string;
  description?: string;
}

export interface ChapterItem {
  id: string;
  title: string;
  chapterNumber: string;
  language: string;
  publishedAt?: string;
  scanlationGroup?: string;
}

export interface ComicDetail extends ComicSummary {
  author?: string;
  genres: string[];
  chapters: ChapterItem[];
}

export interface ChapterPages {
  sourceId: string;
  chapterId: string;
  title: string;
  pages: string[];
  referer?: string;
}

export interface HealthCheckResult {
  sourceId: string;
  ok: boolean;
  latencyMs: number;
  message: string;
}

export interface SourceProvider {
  id: string;
  getPopular(
    baseUrl: string,
    page?: number,
    category?: ExploreCategoryFilter
  ): Promise<ComicSummary[]>;
  getLatest(
    baseUrl: string,
    page?: number,
    category?: ExploreCategoryFilter
  ): Promise<ComicSummary[]>;
  search(
    baseUrl: string,
    query: string,
    page?: number,
    category?: ExploreCategoryFilter
  ): Promise<ComicSummary[]>;
  getComicDetail(baseUrl: string, comicId: string): Promise<ComicDetail | null>;
  getChapterPages(baseUrl: string, chapterId: string): Promise<ChapterPages | null>;
  healthCheck(baseUrl: string): Promise<HealthCheckResult>;
}

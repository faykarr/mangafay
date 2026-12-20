import crypto from "node:crypto";
import { getDb, type AnimeSourceConfigRow } from "./index";

export type WatchlistStatus = "watching" | "plan_to_watch" | "completed";

export interface AnimeSourceConfig {
  id: string;
  name: string;
  description: string;
  baseUrl: string;
  enabled: boolean;
  language: string;
  priority: number;
  updatedAt: string;
}

export interface AnimeWatchlistRecord {
  id: string;
  userId: string;
  sourceId: string;
  animeId: string;
  title: string;
  coverUrl: string;
  status: WatchlistStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AnimeWatchHistoryRecord {
  id: string;
  userId: string;
  sourceId: string;
  animeId: string;
  animeTitle: string;
  coverUrl: string;
  episodeId: string;
  episodeTitle: string;
  episodeNumber: string;
  updatedAt: string;
}

// --- Anime Source Configs ---

function mapAnimeSource(row: AnimeSourceConfigRow): AnimeSourceConfig {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    baseUrl: row.base_url,
    enabled: Boolean(row.enabled),
    language: row.language,
    priority: row.priority,
    updatedAt: row.updated_at,
  };
}

export function listAnimeSourceConfigs(): AnimeSourceConfig[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM anime_source_configs ORDER BY priority ASC, name ASC`)
    .all() as unknown as AnimeSourceConfigRow[];
  return rows.map(mapAnimeSource);
}

export function getAnimeSourceConfig(id: string): AnimeSourceConfig | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM anime_source_configs WHERE id = ? LIMIT 1`)
    .get(id) as unknown as AnimeSourceConfigRow | undefined;
  return row ? mapAnimeSource(row) : null;
}

export function updateAnimeSourceConfig(
  id: string,
  updates: { baseUrl?: string; enabled?: boolean }
): AnimeSourceConfig | null {
  const existing = getAnimeSourceConfig(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date().toISOString();
  const nextUrl =
    updates.baseUrl !== undefined
      ? updates.baseUrl.trim().replace(/\/+$/, "")
      : existing.baseUrl;
  const nextEnabled =
    updates.enabled !== undefined
      ? updates.enabled
        ? 1
        : 0
      : existing.enabled
      ? 1
      : 0;

  db.prepare(
    `UPDATE anime_source_configs SET base_url = ?, enabled = ?, updated_at = ? WHERE id = ?`
  ).run(nextUrl, nextEnabled, now, id);

  return getAnimeSourceConfig(id);
}

// --- Anime Watchlist ---

interface RawWatchlistRow {
  id: string;
  user_id: string;
  source_id: string;
  anime_id: string;
  title: string;
  cover_url: string;
  status: WatchlistStatus;
  created_at: string;
  updated_at: string;
}

function mapWatchlist(row: RawWatchlistRow): AnimeWatchlistRecord {
  return {
    id: row.id,
    userId: row.user_id,
    sourceId: row.source_id,
    animeId: row.anime_id,
    title: row.title,
    coverUrl: row.cover_url,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listAnimeWatchlist(
  userId: string,
  status?: WatchlistStatus
): AnimeWatchlistRecord[] {
  const db = getDb();
  const rows = (
    status
      ? db
          .prepare(
            `SELECT * FROM anime_watchlist WHERE user_id = ? AND status = ? ORDER BY updated_at DESC`
          )
          .all(userId, status)
      : db
          .prepare(
            `SELECT * FROM anime_watchlist WHERE user_id = ? ORDER BY updated_at DESC`
          )
          .all(userId)
  ) as unknown as RawWatchlistRow[];
  return rows.map(mapWatchlist);
}

export function upsertAnimeWatchlist(input: {
  userId: string;
  sourceId: string;
  animeId: string;
  title: string;
  coverUrl: string;
  status: WatchlistStatus;
}): AnimeWatchlistRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  db.prepare(
    `INSERT INTO anime_watchlist (id, user_id, source_id, anime_id, title, cover_url, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, source_id, anime_id) DO UPDATE SET
       title = excluded.title,
       cover_url = excluded.cover_url,
       status = excluded.status,
       updated_at = excluded.updated_at`
  ).run(
    id,
    input.userId,
    input.sourceId,
    input.animeId,
    input.title,
    input.coverUrl,
    input.status,
    now,
    now
  );

  const row = db
    .prepare(
      `SELECT * FROM anime_watchlist WHERE user_id = ? AND source_id = ? AND anime_id = ? LIMIT 1`
    )
    .get(input.userId, input.sourceId, input.animeId) as unknown as RawWatchlistRow;
  return mapWatchlist(row);
}

export function deleteAnimeWatchlist(
  userId: string,
  sourceId: string,
  animeId: string
): boolean {
  const db = getDb();
  const result = db
    .prepare(
      `DELETE FROM anime_watchlist WHERE user_id = ? AND source_id = ? AND anime_id = ?`
    )
    .run(userId, sourceId, animeId);
  return Number(result.changes) > 0;
}

// --- Anime Watch History ---

interface RawAnimeHistoryRow {
  id: string;
  user_id: string;
  source_id: string;
  anime_id: string;
  anime_title: string;
  cover_url: string;
  episode_id: string;
  episode_title: string;
  episode_number: string;
  updated_at: string;
}

function mapAnimeHistory(row: RawAnimeHistoryRow): AnimeWatchHistoryRecord {
  return {
    id: row.id,
    userId: row.user_id,
    sourceId: row.source_id,
    animeId: row.anime_id,
    animeTitle: row.anime_title,
    coverUrl: row.cover_url,
    episodeId: row.episode_id,
    episodeTitle: row.episode_title,
    episodeNumber: row.episode_number,
    updatedAt: row.updated_at,
  };
}

export function listAnimeWatchHistory(
  userId: string,
  limit = 50
): AnimeWatchHistoryRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM anime_watch_history WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?`
    )
    .all(userId, limit) as unknown as RawAnimeHistoryRow[];
  return rows.map(mapAnimeHistory);
}

export function getAnimeHistory(
  userId: string,
  sourceId: string,
  animeId: string
): AnimeWatchHistoryRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT * FROM anime_watch_history WHERE user_id = ? AND source_id = ? AND anime_id = ? LIMIT 1`
    )
    .get(userId, sourceId, animeId) as unknown as RawAnimeHistoryRow | undefined;
  return row ? mapAnimeHistory(row) : null;
}

export function upsertAnimeWatchHistory(input: {
  userId: string;
  sourceId: string;
  animeId: string;
  animeTitle: string;
  coverUrl: string;
  episodeId: string;
  episodeTitle: string;
  episodeNumber: string;
}): AnimeWatchHistoryRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  db.prepare(
    `INSERT INTO anime_watch_history
      (id, user_id, source_id, anime_id, anime_title, cover_url, episode_id, episode_title, episode_number, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, source_id, anime_id) DO UPDATE SET
       anime_title = excluded.anime_title,
       cover_url = excluded.cover_url,
       episode_id = excluded.episode_id,
       episode_title = excluded.episode_title,
       episode_number = excluded.episode_number,
       updated_at = excluded.updated_at`
  ).run(
    id,
    input.userId,
    input.sourceId,
    input.animeId,
    input.animeTitle,
    input.coverUrl,
    input.episodeId,
    input.episodeTitle,
    input.episodeNumber,
    now
  );

  const row = db
    .prepare(
      `SELECT * FROM anime_watch_history WHERE user_id = ? AND source_id = ? AND anime_id = ? LIMIT 1`
    )
    .get(input.userId, input.sourceId, input.animeId) as unknown as RawAnimeHistoryRow;
  return mapAnimeHistory(row);
}

export function deleteAnimeWatchHistory(
  userId: string,
  sourceId: string,
  animeId: string
): boolean {
  const db = getDb();
  const result = db
    .prepare(
      `DELETE FROM anime_watch_history WHERE user_id = ? AND source_id = ? AND anime_id = ?`
    )
    .run(userId, sourceId, animeId);
  return Number(result.changes) > 0;
}

import crypto from "node:crypto";
import { getDb } from "./index";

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

function mapAnimeSource(row: Record<string, unknown>): AnimeSourceConfig {
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description || ""),
    baseUrl: String(row.base_url),
    enabled: Boolean(Number(row.enabled)),
    language: String(row.language || "id"),
    priority: Number(row.priority || 10),
    updatedAt: String(row.updated_at),
  };
}

export async function listAnimeSourceConfigs(): Promise<AnimeSourceConfig[]> {
  const db = await getDb();
  const res = await db.execute(
    `SELECT * FROM anime_source_configs ORDER BY priority ASC, name ASC`
  );
  return res.rows.map((r) => mapAnimeSource(r as Record<string, unknown>));
}

export async function getAnimeSourceConfig(
  id: string
): Promise<AnimeSourceConfig | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM anime_source_configs WHERE id = ? LIMIT 1`,
    args: [id],
  });
  return res.rows[0] ? mapAnimeSource(res.rows[0] as Record<string, unknown>) : null;
}

export async function updateAnimeSourceConfig(
  id: string,
  updates: { baseUrl?: string; enabled?: boolean }
): Promise<AnimeSourceConfig | null> {
  const existing = await getAnimeSourceConfig(id);
  if (!existing) return null;

  const db = await getDb();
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

  await db.execute({
    sql: `UPDATE anime_source_configs SET base_url = ?, enabled = ?, updated_at = ? WHERE id = ?`,
    args: [nextUrl, nextEnabled, now, id],
  });

  return getAnimeSourceConfig(id);
}

// --- Anime Watchlist ---

function mapWatchlist(row: Record<string, unknown>): AnimeWatchlistRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    sourceId: String(row.source_id),
    animeId: String(row.anime_id),
    title: String(row.title),
    coverUrl: String(row.cover_url || ""),
    status: String(row.status) as WatchlistStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function listAnimeWatchlist(
  userId: string,
  status?: WatchlistStatus
): Promise<AnimeWatchlistRecord[]> {
  const db = await getDb();
  const res = status
    ? await db.execute({
        sql: `SELECT * FROM anime_watchlist WHERE user_id = ? AND status = ? ORDER BY updated_at DESC`,
        args: [userId, status],
      })
    : await db.execute({
        sql: `SELECT * FROM anime_watchlist WHERE user_id = ? ORDER BY updated_at DESC`,
        args: [userId],
      });
  return res.rows.map((r) => mapWatchlist(r as Record<string, unknown>));
}

export async function upsertAnimeWatchlist(input: {
  userId: string;
  sourceId: string;
  animeId: string;
  title: string;
  coverUrl: string;
  status: WatchlistStatus;
}): Promise<AnimeWatchlistRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  await db.execute({
    sql: `INSERT INTO anime_watchlist (id, user_id, source_id, anime_id, title, cover_url, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, source_id, anime_id) DO UPDATE SET
            title = excluded.title,
            cover_url = excluded.cover_url,
            status = excluded.status,
            updated_at = excluded.updated_at`,
    args: [
      id,
      input.userId,
      input.sourceId,
      input.animeId,
      input.title,
      input.coverUrl,
      input.status,
      now,
      now,
    ],
  });

  const res = await db.execute({
    sql: `SELECT * FROM anime_watchlist WHERE user_id = ? AND source_id = ? AND anime_id = ? LIMIT 1`,
    args: [input.userId, input.sourceId, input.animeId],
  });
  return mapWatchlist(res.rows[0] as Record<string, unknown>);
}

export async function deleteAnimeWatchlist(
  userId: string,
  sourceId: string,
  animeId: string
): Promise<boolean> {
  const db = await getDb();
  const result = await db.execute({
    sql: `DELETE FROM anime_watchlist WHERE user_id = ? AND source_id = ? AND anime_id = ?`,
    args: [userId, sourceId, animeId],
  });
  return result.rowsAffected > 0;
}

// --- Anime Watch History ---

function mapAnimeHistory(row: Record<string, unknown>): AnimeWatchHistoryRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    sourceId: String(row.source_id),
    animeId: String(row.anime_id),
    animeTitle: String(row.anime_title),
    coverUrl: String(row.cover_url || ""),
    episodeId: String(row.episode_id),
    episodeTitle: String(row.episode_title),
    episodeNumber: String(row.episode_number || ""),
    updatedAt: String(row.updated_at),
  };
}

export async function listAnimeWatchHistory(
  userId: string,
  limit = 50
): Promise<AnimeWatchHistoryRecord[]> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM anime_watch_history WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?`,
    args: [userId, limit],
  });
  return res.rows.map((r) => mapAnimeHistory(r as Record<string, unknown>));
}

export async function getAnimeHistory(
  userId: string,
  sourceId: string,
  animeId: string
): Promise<AnimeWatchHistoryRecord | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM anime_watch_history WHERE user_id = ? AND source_id = ? AND anime_id = ? LIMIT 1`,
    args: [userId, sourceId, animeId],
  });
  return res.rows[0]
    ? mapAnimeHistory(res.rows[0] as Record<string, unknown>)
    : null;
}

export async function upsertAnimeWatchHistory(input: {
  userId: string;
  sourceId: string;
  animeId: string;
  animeTitle: string;
  coverUrl: string;
  episodeId: string;
  episodeTitle: string;
  episodeNumber: string;
}): Promise<AnimeWatchHistoryRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  await db.execute({
    sql: `INSERT INTO anime_watch_history
            (id, user_id, source_id, anime_id, anime_title, cover_url, episode_id, episode_title, episode_number, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, source_id, anime_id) DO UPDATE SET
            anime_title = excluded.anime_title,
            cover_url = excluded.cover_url,
            episode_id = excluded.episode_id,
            episode_title = excluded.episode_title,
            episode_number = excluded.episode_number,
            updated_at = excluded.updated_at`,
    args: [
      id,
      input.userId,
      input.sourceId,
      input.animeId,
      input.animeTitle,
      input.coverUrl,
      input.episodeId,
      input.episodeTitle,
      input.episodeNumber,
      now,
    ],
  });

  const res = await db.execute({
    sql: `SELECT * FROM anime_watch_history WHERE user_id = ? AND source_id = ? AND anime_id = ? LIMIT 1`,
    args: [input.userId, input.sourceId, input.animeId],
  });
  return mapAnimeHistory(res.rows[0] as Record<string, unknown>);
}

export async function deleteAnimeWatchHistory(
  userId: string,
  sourceId: string,
  animeId: string
): Promise<boolean> {
  const db = await getDb();
  const result = await db.execute({
    sql: `DELETE FROM anime_watch_history WHERE user_id = ? AND source_id = ? AND anime_id = ?`,
    args: [userId, sourceId, animeId],
  });
  return result.rowsAffected > 0;
}

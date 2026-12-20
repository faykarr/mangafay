import crypto from "node:crypto";
import { getDb, type SourceConfigRow } from "./index";

export type BookmarkStatus = "reading" | "plan_to_read" | "completed";

export interface ReaderSettings {
  mode: "long-strip" | "single-ltr" | "single-rtl";
  fit: "width" | "height" | "original";
  mangaDirection: "rtl" | "ltr";
  marvelDirection: "ltr" | "rtl";
}

export interface UserRecord {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  preferred_theme: string;
  reader_settings_json: string;
  created_at: string;
}

export interface PublicUser {
  id: string;
  username: string;
  email: string;
  preferredTheme: string;
  readerSettings: ReaderSettings;
  createdAt: string;
}

export interface SourceConfig {
  id: string;
  name: string;
  description: string;
  baseUrl: string;
  enabled: boolean;
  categories: string[];
  language: string;
  priority: number;
  updatedAt: string;
}

export interface BookmarkRecord {
  id: string;
  userId: string;
  sourceId: string;
  comicId: string;
  title: string;
  coverUrl: string;
  category: string;
  status: BookmarkStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ReadingHistoryRecord {
  id: string;
  userId: string;
  sourceId: string;
  comicId: string;
  comicTitle: string;
  coverUrl: string;
  chapterId: string;
  chapterTitle: string;
  chapterNumber: string;
  pageIndex: number;
  totalPages: number;
  updatedAt: string;
}

const DEFAULT_READER_SETTINGS: ReaderSettings = {
  mode: "long-strip",
  fit: "width",
  mangaDirection: "rtl",
  marvelDirection: "ltr",
};

export function toPublicUser(row: UserRecord): PublicUser {
  let readerSettings = DEFAULT_READER_SETTINGS;
  try {
    readerSettings = {
      ...DEFAULT_READER_SETTINGS,
      ...JSON.parse(row.reader_settings_json),
    };
  } catch {
    // fallback default
  }

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    preferredTheme: row.preferred_theme || "dark",
    readerSettings,
    createdAt: row.created_at,
  };
}

export function createUser(input: {
  username: string;
  email: string;
  passwordHash: string;
}): PublicUser {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, username, email, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, input.username.trim(), input.email.trim().toLowerCase(), input.passwordHash, now);

  const row = db
    .prepare(`SELECT * FROM users WHERE id = ?`)
    .get(id) as unknown as UserRecord;
  return toPublicUser(row);
}

export function findUserByEmailOrUsername(identifier: string): UserRecord | null {
  const db = getDb();
  const normalized = identifier.trim().toLowerCase();
  const row = db
    .prepare(
      `SELECT * FROM users WHERE lower(email) = ? OR lower(username) = ? LIMIT 1`
    )
    .get(normalized, normalized) as unknown as UserRecord | undefined;
  return row ?? null;
}

export function findUserById(id: string): UserRecord | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
    .get(id) as unknown as UserRecord | undefined;
  return row ?? null;
}

export function updateUserPreferences(
  userId: string,
  prefs: { preferredTheme?: string; readerSettings?: Partial<ReaderSettings> }
): PublicUser | null {
  const existing = findUserById(userId);
  if (!existing) return null;

  const db = getDb();
  const nextTheme = prefs.preferredTheme ?? existing.preferred_theme;
  let nextReader = DEFAULT_READER_SETTINGS;
  try {
    nextReader = {
      ...DEFAULT_READER_SETTINGS,
      ...JSON.parse(existing.reader_settings_json),
      ...(prefs.readerSettings ?? {}),
    };
  } catch {
    nextReader = { ...DEFAULT_READER_SETTINGS, ...(prefs.readerSettings ?? {}) };
  }

  db.prepare(
    `UPDATE users SET preferred_theme = ?, reader_settings_json = ? WHERE id = ?`
  ).run(nextTheme, JSON.stringify(nextReader), userId);

  const updated = findUserById(userId);
  return updated ? toPublicUser(updated) : null;
}

export function createSessionRecord(userId: string, tokenHash: string, ttlDays = 30) {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);
  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(id, userId, tokenHash, expiresAt.toISOString(), now.toISOString());
  return { id, expiresAt };
}

export function findUserBySessionTokenHash(tokenHash: string): PublicUser | null {
  const db = getDb();
  const now = new Date().toISOString();
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?
       LIMIT 1`
    )
    .get(tokenHash, now) as unknown as UserRecord | undefined;
  return row ? toPublicUser(row) : null;
}

export function deleteSessionByTokenHash(tokenHash: string) {
  const db = getDb();
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}

// --- Source Configs ---

function mapSourceRow(row: SourceConfigRow): SourceConfig {
  let categories: string[] = [];
  try {
    categories = JSON.parse(row.categories_json);
  } catch {
    categories = [];
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    baseUrl: row.base_url,
    enabled: Boolean(row.enabled),
    categories,
    language: row.language,
    priority: row.priority,
    updatedAt: row.updated_at,
  };
}

export function listSourceConfigs(): SourceConfig[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM source_configs ORDER BY priority ASC, name ASC`)
    .all() as unknown as SourceConfigRow[];
  return rows.map(mapSourceRow);
}

export function getSourceConfig(id: string): SourceConfig | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT * FROM source_configs WHERE id = ? LIMIT 1`)
    .get(id) as unknown as SourceConfigRow | undefined;
  return row ? mapSourceRow(row) : null;
}

export function updateSourceConfig(
  id: string,
  updates: { baseUrl?: string; enabled?: boolean; language?: string }
): SourceConfig | null {
  const existing = getSourceConfig(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date().toISOString();
  const nextUrl = updates.baseUrl !== undefined ? updates.baseUrl.trim().replace(/\/+$/, "") : existing.baseUrl;
  const nextEnabled = updates.enabled !== undefined ? (updates.enabled ? 1 : 0) : (existing.enabled ? 1 : 0);
  const nextLang = updates.language !== undefined ? updates.language : existing.language;

  db.prepare(
    `UPDATE source_configs SET base_url = ?, enabled = ?, language = ?, updated_at = ? WHERE id = ?`
  ).run(nextUrl, nextEnabled, nextLang, now, id);

  return getSourceConfig(id);
}

// --- Bookmarks / Library ---

interface RawBookmarkRow {
  id: string;
  user_id: string;
  source_id: string;
  comic_id: string;
  title: string;
  cover_url: string;
  category: string;
  status: BookmarkStatus;
  created_at: string;
  updated_at: string;
}

function mapBookmark(row: RawBookmarkRow): BookmarkRecord {
  return {
    id: row.id,
    userId: row.user_id,
    sourceId: row.source_id,
    comicId: row.comic_id,
    title: row.title,
    coverUrl: row.cover_url,
    category: row.category,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listBookmarks(userId: string, status?: BookmarkStatus): BookmarkRecord[] {
  const db = getDb();
  const rows = (
    status
      ? db
          .prepare(
            `SELECT * FROM bookmarks WHERE user_id = ? AND status = ? ORDER BY updated_at DESC`
          )
          .all(userId, status)
      : db
          .prepare(`SELECT * FROM bookmarks WHERE user_id = ? ORDER BY updated_at DESC`)
          .all(userId)
  ) as unknown as RawBookmarkRow[];
  return rows.map(mapBookmark);
}

export function upsertBookmark(input: {
  userId: string;
  sourceId: string;
  comicId: string;
  title: string;
  coverUrl: string;
  category: string;
  status: BookmarkStatus;
}): BookmarkRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  db.prepare(
    `INSERT INTO bookmarks (id, user_id, source_id, comic_id, title, cover_url, category, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, source_id, comic_id) DO UPDATE SET
       title = excluded.title,
       cover_url = excluded.cover_url,
       category = excluded.category,
       status = excluded.status,
       updated_at = excluded.updated_at`
  ).run(
    id,
    input.userId,
    input.sourceId,
    input.comicId,
    input.title,
    input.coverUrl,
    input.category,
    input.status,
    now,
    now
  );

  const row = db
    .prepare(
      `SELECT * FROM bookmarks WHERE user_id = ? AND source_id = ? AND comic_id = ? LIMIT 1`
    )
    .get(input.userId, input.sourceId, input.comicId) as unknown as RawBookmarkRow;
  return mapBookmark(row);
}

export function deleteBookmark(userId: string, sourceId: string, comicId: string): boolean {
  const db = getDb();
  const result = db
    .prepare(
      `DELETE FROM bookmarks WHERE user_id = ? AND source_id = ? AND comic_id = ?`
    )
    .run(userId, sourceId, comicId);
  return Number(result.changes) > 0;
}

// --- Reading History ---

interface RawHistoryRow {
  id: string;
  user_id: string;
  source_id: string;
  comic_id: string;
  comic_title: string;
  cover_url: string;
  chapter_id: string;
  chapter_title: string;
  chapter_number: string;
  page_index: number;
  total_pages: number;
  updated_at: string;
}

function mapHistory(row: RawHistoryRow): ReadingHistoryRecord {
  return {
    id: row.id,
    userId: row.user_id,
    sourceId: row.source_id,
    comicId: row.comic_id,
    comicTitle: row.comic_title,
    coverUrl: row.cover_url,
    chapterId: row.chapter_id,
    chapterTitle: row.chapter_title,
    chapterNumber: row.chapter_number,
    pageIndex: row.page_index,
    totalPages: row.total_pages,
    updatedAt: row.updated_at,
  };
}

export function listReadingHistory(userId: string, limit = 50): ReadingHistoryRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM reading_history WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?`
    )
    .all(userId, limit) as unknown as RawHistoryRow[];
  return rows.map(mapHistory);
}

export function getComicHistory(
  userId: string,
  sourceId: string,
  comicId: string
): ReadingHistoryRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT * FROM reading_history WHERE user_id = ? AND source_id = ? AND comic_id = ? LIMIT 1`
    )
    .get(userId, sourceId, comicId) as unknown as RawHistoryRow | undefined;
  return row ? mapHistory(row) : null;
}

export function upsertReadingHistory(input: {
  userId: string;
  sourceId: string;
  comicId: string;
  comicTitle: string;
  coverUrl: string;
  chapterId: string;
  chapterTitle: string;
  chapterNumber: string;
  pageIndex: number;
  totalPages: number;
}): ReadingHistoryRecord {
  const db = getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  db.prepare(
    `INSERT INTO reading_history
      (id, user_id, source_id, comic_id, comic_title, cover_url, chapter_id, chapter_title, chapter_number, page_index, total_pages, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, source_id, comic_id) DO UPDATE SET
       comic_title = excluded.comic_title,
       cover_url = excluded.cover_url,
       chapter_id = excluded.chapter_id,
       chapter_title = excluded.chapter_title,
       chapter_number = excluded.chapter_number,
       page_index = excluded.page_index,
       total_pages = excluded.total_pages,
       updated_at = excluded.updated_at`
  ).run(
    id,
    input.userId,
    input.sourceId,
    input.comicId,
    input.comicTitle,
    input.coverUrl,
    input.chapterId,
    input.chapterTitle,
    input.chapterNumber,
    input.pageIndex,
    input.totalPages,
    now
  );

  const row = db
    .prepare(
      `SELECT * FROM reading_history WHERE user_id = ? AND source_id = ? AND comic_id = ? LIMIT 1`
    )
    .get(input.userId, input.sourceId, input.comicId) as unknown as RawHistoryRow;
  return mapHistory(row);
}

export function deleteReadingHistory(userId: string, sourceId: string, comicId: string): boolean {
  const db = getDb();
  const result = db
    .prepare(
      `DELETE FROM reading_history WHERE user_id = ? AND source_id = ? AND comic_id = ?`
    )
    .run(userId, sourceId, comicId);
  return Number(result.changes) > 0;
}

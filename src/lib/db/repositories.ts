import crypto from "node:crypto";
import { getDb } from "./index";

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

function rowToUser(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    username: String(row.username),
    email: String(row.email),
    password_hash: String(row.password_hash),
    preferred_theme: String(row.preferred_theme || "dark"),
    reader_settings_json: String(row.reader_settings_json || "{}"),
    created_at: String(row.created_at),
  };
}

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

export async function createUser(input: {
  username: string;
  email: string;
  passwordHash: string;
}): Promise<PublicUser> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await db.execute({
    sql: `INSERT INTO users (id, username, email, password_hash, created_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [
      id,
      input.username.trim(),
      input.email.trim().toLowerCase(),
      input.passwordHash,
      now,
    ],
  });

  const res = await db.execute({
    sql: `SELECT * FROM users WHERE id = ?`,
    args: [id],
  });
  return toPublicUser(rowToUser(res.rows[0] as Record<string, unknown>));
}

export async function findUserByEmailOrUsername(
  identifier: string
): Promise<UserRecord | null> {
  const db = await getDb();
  const normalized = identifier.trim().toLowerCase();
  const res = await db.execute({
    sql: `SELECT * FROM users WHERE lower(email) = ? OR lower(username) = ? LIMIT 1`,
    args: [normalized, normalized],
  });
  return res.rows[0] ? rowToUser(res.rows[0] as Record<string, unknown>) : null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM users WHERE id = ? LIMIT 1`,
    args: [id],
  });
  return res.rows[0] ? rowToUser(res.rows[0] as Record<string, unknown>) : null;
}

export async function updateUserPreferences(
  userId: string,
  prefs: { preferredTheme?: string; readerSettings?: Partial<ReaderSettings> }
): Promise<PublicUser | null> {
  const existing = await findUserById(userId);
  if (!existing) return null;

  const db = await getDb();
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

  await db.execute({
    sql: `UPDATE users SET preferred_theme = ?, reader_settings_json = ? WHERE id = ?`,
    args: [nextTheme, JSON.stringify(nextReader), userId],
  });

  const updated = await findUserById(userId);
  return updated ? toPublicUser(updated) : null;
}

export async function createSessionRecord(
  userId: string,
  tokenHash: string,
  ttlDays = 30
) {
  const db = await getDb();
  const id = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);
  await db.execute({
    sql: `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [id, userId, tokenHash, expiresAt.toISOString(), now.toISOString()],
  });
  return { id, expiresAt };
}

export async function findUserBySessionTokenHash(
  tokenHash: string
): Promise<PublicUser | null> {
  const db = await getDb();
  const now = new Date().toISOString();
  const res = await db.execute({
    sql: `SELECT u.* FROM sessions s
          JOIN users u ON u.id = s.user_id
          WHERE s.token_hash = ? AND s.expires_at > ?
          LIMIT 1`,
    args: [tokenHash, now],
  });
  return res.rows[0]
    ? toPublicUser(rowToUser(res.rows[0] as Record<string, unknown>))
    : null;
}

export async function deleteSessionByTokenHash(tokenHash: string) {
  const db = await getDb();
  await db.execute({
    sql: `DELETE FROM sessions WHERE token_hash = ?`,
    args: [tokenHash],
  });
}

// --- Source Configs ---

function mapSourceRow(row: Record<string, unknown>): SourceConfig {
  let categories: string[] = [];
  try {
    categories = JSON.parse(String(row.categories_json || "[]"));
  } catch {
    categories = [];
  }
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description || ""),
    baseUrl: String(row.base_url),
    enabled: Boolean(Number(row.enabled)),
    categories,
    language: String(row.language || "id"),
    priority: Number(row.priority || 10),
    updatedAt: String(row.updated_at),
  };
}

export async function listSourceConfigs(): Promise<SourceConfig[]> {
  const db = await getDb();
  const res = await db.execute(
    `SELECT * FROM source_configs ORDER BY priority ASC, name ASC`
  );
  return res.rows.map((r) => mapSourceRow(r as Record<string, unknown>));
}

export async function getSourceConfig(id: string): Promise<SourceConfig | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM source_configs WHERE id = ? LIMIT 1`,
    args: [id],
  });
  return res.rows[0] ? mapSourceRow(res.rows[0] as Record<string, unknown>) : null;
}

export async function updateSourceConfig(
  id: string,
  updates: { baseUrl?: string; enabled?: boolean; language?: string }
): Promise<SourceConfig | null> {
  const existing = await getSourceConfig(id);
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
  const nextLang = updates.language !== undefined ? updates.language : existing.language;

  await db.execute({
    sql: `UPDATE source_configs SET base_url = ?, enabled = ?, language = ?, updated_at = ? WHERE id = ?`,
    args: [nextUrl, nextEnabled, nextLang, now, id],
  });

  return getSourceConfig(id);
}

// --- Bookmarks / Library ---

function mapBookmark(row: Record<string, unknown>): BookmarkRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    sourceId: String(row.source_id),
    comicId: String(row.comic_id),
    title: String(row.title),
    coverUrl: String(row.cover_url || ""),
    category: String(row.category || "manga"),
    status: String(row.status) as BookmarkStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function listBookmarks(
  userId: string,
  status?: BookmarkStatus
): Promise<BookmarkRecord[]> {
  const db = await getDb();
  const res = status
    ? await db.execute({
        sql: `SELECT * FROM bookmarks WHERE user_id = ? AND status = ? ORDER BY updated_at DESC`,
        args: [userId, status],
      })
    : await db.execute({
        sql: `SELECT * FROM bookmarks WHERE user_id = ? ORDER BY updated_at DESC`,
        args: [userId],
      });
  return res.rows.map((r) => mapBookmark(r as Record<string, unknown>));
}

export async function upsertBookmark(input: {
  userId: string;
  sourceId: string;
  comicId: string;
  title: string;
  coverUrl: string;
  category: string;
  status: BookmarkStatus;
}): Promise<BookmarkRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  await db.execute({
    sql: `INSERT INTO bookmarks (id, user_id, source_id, comic_id, title, cover_url, category, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(user_id, source_id, comic_id) DO UPDATE SET
            title = excluded.title,
            cover_url = excluded.cover_url,
            category = excluded.category,
            status = excluded.status,
            updated_at = excluded.updated_at`,
    args: [
      id,
      input.userId,
      input.sourceId,
      input.comicId,
      input.title,
      input.coverUrl,
      input.category,
      input.status,
      now,
      now,
    ],
  });

  const res = await db.execute({
    sql: `SELECT * FROM bookmarks WHERE user_id = ? AND source_id = ? AND comic_id = ? LIMIT 1`,
    args: [input.userId, input.sourceId, input.comicId],
  });
  return mapBookmark(res.rows[0] as Record<string, unknown>);
}

export async function deleteBookmark(
  userId: string,
  sourceId: string,
  comicId: string
): Promise<boolean> {
  const db = await getDb();
  const result = await db.execute({
    sql: `DELETE FROM bookmarks WHERE user_id = ? AND source_id = ? AND comic_id = ?`,
    args: [userId, sourceId, comicId],
  });
  return result.rowsAffected > 0;
}

// --- Reading History ---

function mapHistory(row: Record<string, unknown>): ReadingHistoryRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    sourceId: String(row.source_id),
    comicId: String(row.comic_id),
    comicTitle: String(row.comic_title),
    coverUrl: String(row.cover_url || ""),
    chapterId: String(row.chapter_id),
    chapterTitle: String(row.chapter_title),
    chapterNumber: String(row.chapter_number || ""),
    pageIndex: Number(row.page_index || 0),
    totalPages: Number(row.total_pages || 1),
    updatedAt: String(row.updated_at),
  };
}

export async function listReadingHistory(
  userId: string,
  limit = 50
): Promise<ReadingHistoryRecord[]> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM reading_history WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?`,
    args: [userId, limit],
  });
  return res.rows.map((r) => mapHistory(r as Record<string, unknown>));
}

export async function getComicHistory(
  userId: string,
  sourceId: string,
  comicId: string
): Promise<ReadingHistoryRecord | null> {
  const db = await getDb();
  const res = await db.execute({
    sql: `SELECT * FROM reading_history WHERE user_id = ? AND source_id = ? AND comic_id = ? LIMIT 1`,
    args: [userId, sourceId, comicId],
  });
  return res.rows[0] ? mapHistory(res.rows[0] as Record<string, unknown>) : null;
}

export async function upsertReadingHistory(input: {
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
}): Promise<ReadingHistoryRecord> {
  const db = await getDb();
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  await db.execute({
    sql: `INSERT INTO reading_history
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
            updated_at = excluded.updated_at`,
    args: [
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
      now,
    ],
  });

  const res = await db.execute({
    sql: `SELECT * FROM reading_history WHERE user_id = ? AND source_id = ? AND comic_id = ? LIMIT 1`,
    args: [input.userId, input.sourceId, input.comicId],
  });
  return mapHistory(res.rows[0] as Record<string, unknown>);
}

export async function deleteReadingHistory(
  userId: string,
  sourceId: string,
  comicId: string
): Promise<boolean> {
  const db = await getDb();
  const result = await db.execute({
    sql: `DELETE FROM reading_history WHERE user_id = ? AND source_id = ? AND comic_id = ?`,
    args: [userId, sourceId, comicId],
  });
  return result.rowsAffected > 0;
}

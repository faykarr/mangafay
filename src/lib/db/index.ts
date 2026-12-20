import { createClient, type Client } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

export interface SourceConfigRow {
  id: string;
  name: string;
  description: string;
  base_url: string;
  enabled: number;
  categories_json: string;
  language: string;
  priority: number;
  updated_at: string;
}

export interface AnimeSourceConfigRow {
  id: string;
  name: string;
  description: string;
  base_url: string;
  enabled: number;
  language: string;
  priority: number;
  updated_at: string;
}

const DEFAULT_SOURCES: Omit<SourceConfigRow, "updated_at">[] = [
  {
    id: "sankanime",
    name: "Sankanime (Komik Sub Indo)",
    description:
      "REST API super cepat & lengkap (30–40 komik per halaman, Manga/Manhwa/Manhua Sub Indo tanpa iklan).",
    base_url: "https://www.sankavollerei.web.id",
    enabled: 1,
    categories_json: JSON.stringify(["manga", "manhwa", "manhua"]),
    language: "id",
    priority: 1,
  },
  {
    id: "komikindo",
    name: "KomikIndo (Sub Indo)",
    description:
      "Katalog populer Manga, Manhwa, dan Manhua terjemahan Indonesia yang cepat dan bebas iklan.",
    base_url: "https://komikindo.sh",
    enabled: 1,
    categories_json: JSON.stringify(["manga", "manhwa", "manhua"]),
    language: "id",
    priority: 2,
  },
  {
    id: "komiku",
    name: "Komiku (Sub Indo)",
    description:
      "Katalog lengkap Manga, Manhwa, dan Manhua terjemahan Indonesia (API & scraper bersih tanpa iklan).",
    base_url: "https://komiku.org",
    enabled: 1,
    categories_json: JSON.stringify(["manga", "manhwa", "manhua"]),
    language: "id",
    priority: 3,
  },
  {
    id: "marvel-comics",
    name: "Komik Marvel & Barat",
    description:
      "Sumber komik Marvel (Spider-Man, Avengers, X-Men, Deadpool, Iron Man, dll). Base URL dapat diubah kapan saja di Settings.",
    base_url: "https://xoxocomic.com",
    enabled: 1,
    categories_json: JSON.stringify(["marvel", "western"]),
    language: "en",
    priority: 4,
  },
  {
    id: "mangadex",
    name: "MangaDex (Sub Indo)",
    description:
      "API resmi MangaDex Sub Indo (sangat lancar di server cloud / Vercel; di ISP lokal Indonesia mungkin perlu DNS/VPN).",
    base_url: "https://api.mangadex.org",
    enabled: 0,
    categories_json: JSON.stringify(["manga", "manhwa", "manhua", "marvel"]),
    language: "id",
    priority: 5,
  },
];

const DEFAULT_ANIME_SOURCES: Omit<AnimeSourceConfigRow, "updated_at">[] = [
  {
    id: "sankanime-anime",
    name: "Sankanime (Anime Sub Indo)",
    description:
      "REST API super cepat & lengkap untuk Anime Sub Indo (Ongoing, Tamat, Jadwal Rilis + Poster, Multi-Server 360p–1080p).",
    base_url: "https://www.sankavollerei.web.id",
    enabled: 1,
    language: "id",
    priority: 1,
  },
  {
    id: "otakudesu",
    name: "Otakudesu (Sub Indo)",
    description:
      "Sumber anime Sub Indo terpopuler dengan pilihan resolusi 360p, 480p, 720p, hingga 1080p (Desustream, Filedon, Mega, dll) dan jadwal rilis.",
    base_url: "https://otakudesu.show",
    enabled: 1,
    language: "id",
    priority: 2,
  },
  {
    id: "anoboy",
    name: "Anoboy (Sub Indo)",
    description:
      "Streaming anime Sub Indo terbaru, ongoing, jadwal rilis mingguan, dan mirror cepat (Google Blogger CDN).",
    base_url: "https://anoboy.be",
    enabled: 1,
    language: "id",
    priority: 3,
  },
  {
    id: "samehadaku",
    name: "Samehadaku (Sub Indo)",
    description:
      "Katalog lengkap anime ongoing & tamat Sub Indo dengan pilihan multi-mirror video.",
    base_url: "https://samehadaku.li",
    enabled: 1,
    language: "id",
    priority: 4,
  },
];

let clientInstance: Client | null = null;
let currentUrlKey: string | null = null;
let initPromise: Promise<void> | null = null;

function resolveDbConfig(): { url: string; authToken?: string } {
  if (process.env.MANGAFAY_DB_PATH === ":memory:") {
    return { url: ":memory:" };
  }

  if (process.env.TURSO_DATABASE_URL) {
    return {
      url: process.env.TURSO_DATABASE_URL.trim(),
      authToken: process.env.TURSO_AUTH_TOKEN?.trim(),
    };
  }

  // Fallback for serverless ephemeral environments if Turso is not yet configured
  if (process.env.VERCEL) {
    return { url: "file:/tmp/mangafay.db" };
  }

  const localPath =
    process.env.MANGAFAY_DB_PATH ||
    path.join(process.cwd(), "data", "mangafay.db");
  const dir = path.dirname(localPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return { url: `file:${localPath.replace(/\\/g, "/")}` };
}

async function initSchema(client: Client) {
  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      preferred_theme TEXT NOT NULL DEFAULT 'dark',
      reader_settings_json TEXT NOT NULL DEFAULT '{"mode":"long-strip","fit":"width","mangaDirection":"rtl","marvelDirection":"ltr"}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS source_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      base_url TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      categories_json TEXT NOT NULL DEFAULT '[]',
      language TEXT NOT NULL DEFAULT 'id',
      priority INTEGER NOT NULL DEFAULT 10,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      comic_id TEXT NOT NULL,
      title TEXT NOT NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'manga',
      status TEXT NOT NULL DEFAULT 'reading',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, source_id, comic_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reading_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      comic_id TEXT NOT NULL,
      comic_title TEXT NOT NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      chapter_id TEXT NOT NULL,
      chapter_title TEXT NOT NULL,
      chapter_number TEXT NOT NULL DEFAULT '',
      page_index INTEGER NOT NULL DEFAULT 0,
      total_pages INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, source_id, comic_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS anime_source_configs (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      base_url TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      language TEXT NOT NULL DEFAULT 'id',
      priority INTEGER NOT NULL DEFAULT 10,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS anime_watchlist (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      anime_id TEXT NOT NULL,
      title TEXT NOT NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'watching',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, source_id, anime_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS anime_watch_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      anime_id TEXT NOT NULL,
      anime_title TEXT NOT NULL,
      cover_url TEXT NOT NULL DEFAULT '',
      episode_id TEXT NOT NULL,
      episode_title TEXT NOT NULL,
      episode_number TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, source_id, anime_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_history_user ON reading_history(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_anime_watchlist_user ON anime_watchlist(user_id, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_anime_history_user ON anime_watch_history(user_id, updated_at DESC);
  `);

  const now = new Date().toISOString();

  for (const src of DEFAULT_SOURCES) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO source_configs
              (id, name, description, base_url, enabled, categories_json, language, priority, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        src.id,
        src.name,
        src.description,
        src.base_url,
        src.enabled,
        src.categories_json,
        src.language,
        src.priority,
        now,
      ],
    });
  }

  for (const src of DEFAULT_ANIME_SOURCES) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO anime_source_configs
              (id, name, description, base_url, enabled, language, priority, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        src.id,
        src.name,
        src.description,
        src.base_url,
        src.enabled,
        src.language,
        src.priority,
        now,
      ],
    });
  }
}

export async function getDb(): Promise<Client> {
  const cfg = resolveDbConfig();
  const key = `${cfg.url}|${cfg.authToken || ""}`;

  if (!clientInstance || currentUrlKey !== key) {
    clientInstance = createClient(cfg);
    currentUrlKey = key;
    initPromise = initSchema(clientInstance);
  }

  if (initPromise) {
    await initPromise;
  }

  return clientInstance;
}

export function resetDbForTests() {
  if (clientInstance) {
    clientInstance.close();
    clientInstance = null;
    currentUrlKey = null;
    initPromise = null;
  }
}

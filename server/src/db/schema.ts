import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { createLogger } from "../logger.js";

const log = createLogger("db");
log.info("process.cwd():", process.cwd());

// tsx 4.x (ESM loader mode) does not reliably set __dirname for transitively
// imported modules. Instead we use process.cwd(), which npm workspace always
// sets to the package directory (server/), so going up one level gives the
// repo root. VIBE_DATA_DIR env var overrides for non-standard setups.
const DATA_DIR = process.env.VIBE_DATA_DIR
  ? path.resolve(process.env.VIBE_DATA_DIR)
  : path.resolve(process.cwd(), "../data");
if (!fs.existsSync(DATA_DIR)) {
  log.info("Creating data directory:", DATA_DIR);
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, "app.sqlite");
log.info("Opening SQLite database:", DB_PATH);

export const db = new Database(DB_PATH);

// Enable WAL for better concurrent read performance
db.pragma("journal_mode = WAL");
log.info("Database ready (WAL mode enabled)");

// Migrate existing databases that don't have the selected_topics column yet
try {
  db.exec(`ALTER TABLE sessions ADD COLUMN selected_topics TEXT`);
  log.info("Migration: added selected_topics column to sessions");
} catch {
  // Column already exists — safe to ignore
}

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'created',
    selected_topics TEXT,
    final_level TEXT,
    material TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    question TEXT NOT NULL,
    options TEXT NOT NULL,
    correct_index INTEGER NOT NULL,
    pool_index INTEGER NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  );

  CREATE TABLE IF NOT EXISTS answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    question_number INTEGER NOT NULL,
    selected_index INTEGER NOT NULL,
    is_correct INTEGER NOT NULL,
    difficulty TEXT NOT NULL,
    answered_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  );
`);

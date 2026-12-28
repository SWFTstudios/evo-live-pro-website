-- Website editor (src/editor.mjs). Database: evo-site-editor.
-- What is live now: one row per changed piece of text or photo. No row = the original from the code.
CREATE TABLE IF NOT EXISTS edits (
  key TEXT PRIMARY KEY,             -- scope:hash, see applyEdits in public/assets/evo-dc.js
  kind TEXT NOT NULL CHECK (kind IN ('text', 'image')),
  original TEXT NOT NULL,           -- the words (or photo path) in the code
  value TEXT NOT NULL,              -- new words, or {"src","alt"} JSON for a photo
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL
);
-- Every publish, forever. value NULL = put back to the original.
CREATE TABLE IF NOT EXISTS edit_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL,
  kind TEXT NOT NULL,
  original TEXT NOT NULL,
  before TEXT,
  value TEXT,
  at TEXT NOT NULL,
  by TEXT NOT NULL
);
-- One-time sign-in links written by the swftstudios.com dashboard, and the editing sessions they open.
-- Only SHA-256 hashes are stored.
CREATE TABLE IF NOT EXISTS tickets (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS editor_sessions (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at INTEGER NOT NULL);

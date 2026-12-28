-- Every photo uploaded in the editor, so the photo library can list them by name (src/editor.mjs).
-- The files are in the evo-site-media bucket. A row stays even when the photo isn't on the page any more.
CREATE TABLE IF NOT EXISTS uploads (
  src TEXT PRIMARY KEY,             -- /media/<name>
  name TEXT NOT NULL,               -- the file's own name, for finding it again
  at TEXT NOT NULL,
  by TEXT NOT NULL
);

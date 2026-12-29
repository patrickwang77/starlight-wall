CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#ffd166',
  effect TEXT NOT NULL DEFAULT 'random',
  play_count INTEGER NOT NULL DEFAULT 0,
  spotlight_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_spotlight_at ON messages (spotlight_at DESC);

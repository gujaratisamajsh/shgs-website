CREATE TABLE IF NOT EXISTS campaigns (
 id TEXT PRIMARY KEY, category TEXT, type TEXT, title TEXT, status TEXT,
 is_archived INTEGER NOT NULL DEFAULT 0, url TEXT, start_date INTEGER, end_date INTEGER,
 data_json TEXT NOT NULL, synced_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_campaigns_category ON campaigns(category);
CREATE INDEX IF NOT EXISTS idx_campaigns_end_date ON campaigns(end_date);
CREATE TABLE IF NOT EXISTS sync_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
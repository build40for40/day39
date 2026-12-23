-- One row per finished upload, kept when its episode is deleted: it's what the upload allowance counts.

CREATE TABLE uploads (
  episode_id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX uploads_owner ON uploads (owner, created_at);

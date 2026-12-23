-- Episodes, their chapters and highlights. Every row belongs to one signed-in user (`owner`, the WorkOS user id).

CREATE TABLE episodes (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  title TEXT NOT NULL,
  media_key TEXT NOT NULL,
  media_type TEXT NOT NULL,
  media_kind TEXT NOT NULL CHECK (media_kind IN ('audio', 'video')),
  size_bytes INTEGER NOT NULL,
  upload_id TEXT,
  duration_ms INTEGER,
  status TEXT NOT NULL,
  error TEXT,
  assembly_id TEXT,
  language TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX episodes_owner ON episodes (owner, created_at);

CREATE TABLE chapters (
  id TEXT PRIMARY KEY,
  episode_id TEXT NOT NULL REFERENCES episodes (id) ON DELETE CASCADE,
  start_ms INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT ''
);
CREATE INDEX chapters_episode ON chapters (episode_id, start_ms);

CREATE TABLE highlights (
  id TEXT PRIMARY KEY,
  episode_id TEXT NOT NULL REFERENCES episodes (id) ON DELETE CASCADE,
  start_ms INTEGER NOT NULL,
  end_ms INTEGER NOT NULL,
  text TEXT NOT NULL,
  speaker TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  score INTEGER,
  source TEXT NOT NULL CHECK (source IN ('auto', 'user')),
  text_edited INTEGER NOT NULL DEFAULT 0,
  colour INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX highlights_episode ON highlights (episode_id, start_ms);

// Every query is scoped to an owner: episodes by their `owner` column, chapters and highlights through their episode.
import { EPISODE_WINDOW_DAYS, MAX_EPISODES, type Chapter, type Episode, type EpisodeDetail, type EpisodeStatus, type Highlight } from "@day39/core";

export interface EpisodeRow {
  id: string;
  owner: string;
  title: string;
  media_key: string;
  media_type: string;
  media_kind: "audio" | "video";
  size_bytes: number;
  upload_id: string | null;
  duration_ms: number | null;
  status: EpisodeStatus;
  error: string | null;
  assembly_id: string | null;
  language: string | null;
  created_at: string;
  updated_at: string;
}

interface ChapterRow {
  id: string;
  start_ms: number;
  title: string;
  summary: string;
}

interface HighlightRow {
  id: string;
  start_ms: number;
  end_ms: number;
  text: string;
  speaker: string;
  reason: string;
  score: number | null;
  source: "auto" | "user";
  text_edited: number;
  colour: number;
  background: string | null;
}

export const now = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

export const episodeOf = (r: EpisodeRow): Episode => ({
  id: r.id,
  title: r.title,
  mediaKind: r.media_kind,
  mediaType: r.media_type,
  sizeBytes: r.size_bytes,
  durationMs: r.duration_ms,
  status: r.status,
  error: r.error,
  language: r.language,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const highlightOf = (r: HighlightRow): Highlight => ({
  id: r.id,
  startMs: r.start_ms,
  endMs: r.end_ms,
  text: r.text,
  speaker: r.speaker,
  reason: r.reason,
  score: r.score,
  source: r.source,
  textEdited: Boolean(r.text_edited),
  colour: r.colour,
  background: r.background,
});

export async function listEpisodes(db: D1Database, owner: string): Promise<Episode[]> {
  const { results } = await db.prepare("SELECT * FROM episodes WHERE owner = ? ORDER BY created_at DESC").bind(owner).all<EpisodeRow>();
  return results.map(episodeOf);
}

export const getEpisode = (db: D1Database, owner: string, id: string) =>
  db.prepare("SELECT * FROM episodes WHERE id = ? AND owner = ?").bind(id, owner).first<EpisodeRow>();

/** For the pipeline, which acts on an episode it was handed and has no caller. */
export const getEpisodeById = (db: D1Database, id: string) => db.prepare("SELECT * FROM episodes WHERE id = ?").bind(id).first<EpisodeRow>();

const DAY_MS = 24 * 60 * 60_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

type NewEpisodeRow = Pick<EpisodeRow, "id" | "owner" | "title" | "media_key" | "media_type" | "media_kind" | "size_bytes" | "upload_id">;

/**
 * Adds an episode if its owner has allowance left, counting uploads started in the last day as well as finished
 * ones. False when there's none. The check and the insert are one statement, so parallel requests can't both pass.
 */
export async function startEpisode(db: D1Database, e: NewEpisodeRow): Promise<boolean> {
  const at = now();
  const { meta } = await db
    .prepare(
      `INSERT INTO episodes (id, owner, title, media_key, media_type, media_kind, size_bytes, upload_id, status, created_at, updated_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'uploading', ?9, ?9
       WHERE (SELECT COUNT(*) FROM uploads WHERE owner = ?2 AND created_at > ?10)
           + (SELECT COUNT(*) FROM episodes WHERE owner = ?2 AND status = 'uploading' AND created_at > ?11) < ?12`,
    )
    .bind(e.id, e.owner, e.title, e.media_key, e.media_type, e.media_kind, e.size_bytes, e.upload_id, at, daysAgo(EPISODE_WINDOW_DAYS), daysAgo(1), MAX_EPISODES)
    .run();
  return meta.changes > 0;
}

/** Spends one of the owner's uploads on an episode. False when there are none left. */
export async function spendUpload(db: D1Database, owner: string, episodeId: string): Promise<boolean> {
  const { meta } = await db
    .prepare("INSERT INTO uploads (episode_id, owner, created_at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM uploads WHERE owner = ?2 AND created_at > ?4) < ?5")
    .bind(episodeId, owner, now(), daysAgo(EPISODE_WINDOW_DAYS), MAX_EPISODES)
    .run();
  return meta.changes > 0;
}

export const refundUpload = (db: D1Database, episodeId: string) => db.prepare("DELETE FROM uploads WHERE episode_id = ?").bind(episodeId).run();

export async function setStatus(db: D1Database, id: string, status: EpisodeStatus, fields: Partial<Pick<EpisodeRow, "error" | "assembly_id" | "duration_ms" | "language" | "upload_id">> = {}) {
  const entries = Object.entries({ status, ...fields, updated_at: now() });
  await db
    .prepare(`UPDATE episodes SET ${entries.map(([k]) => `${k} = ?`).join(", ")} WHERE id = ?`)
    .bind(...entries.map(([, v]) => v ?? null), id)
    .run();
}

export async function episodeDetail(db: D1Database, row: EpisodeRow): Promise<EpisodeDetail> {
  const [chapters, highlights] = await db.batch([
    db.prepare("SELECT id, start_ms, title, summary FROM chapters WHERE episode_id = ? ORDER BY start_ms").bind(row.id),
    db.prepare("SELECT * FROM highlights WHERE episode_id = ? ORDER BY start_ms").bind(row.id),
  ]);
  const end = row.duration_ms ?? 0;
  const cs = (chapters!.results as ChapterRow[]).map((c, i, all): Chapter => ({
    id: c.id,
    title: c.title,
    summary: c.summary,
    startMs: c.start_ms,
    endMs: all[i + 1]?.start_ms ?? Math.max(end, c.start_ms),
  }));
  return { episode: episodeOf(row), chapters: cs, highlights: (highlights!.results as HighlightRow[]).map(highlightOf) };
}

/** A highlight with its episode's owner, so a route can check it in one query. */
export const getHighlight = (db: D1Database, owner: string, id: string) =>
  db
    .prepare("SELECT h.*, e.media_key FROM highlights h JOIN episodes e ON e.id = h.episode_id WHERE h.id = ? AND e.owner = ?")
    .bind(id, owner)
    .first<HighlightRow & { episode_id: string; media_key: string }>();

export const getChapter = (db: D1Database, owner: string, id: string) =>
  db
    .prepare("SELECT c.*, e.duration_ms FROM chapters c JOIN episodes e ON e.id = c.episode_id WHERE c.id = ? AND e.owner = ?")
    .bind(id, owner)
    .first<ChapterRow & { episode_id: string; duration_ms: number | null }>();

export async function nextColour(db: D1Database, episodeId: string): Promise<number> {
  const row = await db.prepare("SELECT COALESCE(MAX(colour) + 1, 0) AS next FROM highlights WHERE episode_id = ?").bind(episodeId).first<{ next: number }>();
  return row?.next ?? 0;
}

export const highlightFromRow = highlightOf;

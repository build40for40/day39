// An episode's pipeline, one queue message per step:
//   transcribe  give AssemblyAI a link to the media and start a transcript with speaker labels
//   poll        check the transcript, again every 15 seconds until it's done, then save it beside the media
//   highlights  Claude picks chapters and highlights, the review narrows them, and they're saved
// A step that fails marks the episode failed with the reason; "Try again" restarts from the failed step.
import type { Transcript } from "@day39/core";
import { checkTranscript, startTranscript, uploadMedia } from "./assemblyai.ts";
import { findHighlights } from "./claude.ts";
import { getEpisodeById, newId, now, setStatus, type EpisodeRow } from "./db.ts";
import { signMediaLink } from "./media-link.ts";

export type Step = "transcribe" | "poll" | "highlights";
export interface PipelineMessage {
  episodeId: string;
  step: Step;
  /** Where the site is being served from, for a link AssemblyAI can open. Only transcribe needs it. */
  origin?: string;
}

export interface PipelineEnv {
  DB: D1Database;
  MEDIA: R2Bucket;
  PIPELINE: Queue<PipelineMessage>;
  ASSEMBLYAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  WORKOS_COOKIE_PASSWORD?: string;
  CLAUDE_MODEL: string;
  REVIEW_MODEL: string;
}

/** The path the API is served under. */
export const PREFIX = "/day39/api";
const POLL_SECONDS = 15;
export const transcriptKey = (episodeId: string) => `episodes/${episodeId}/transcript.json`;

export async function loadTranscript(env: { MEDIA: R2Bucket }, episodeId: string): Promise<Transcript | null> {
  const object = await env.MEDIA.get(transcriptKey(episodeId));
  return object ? object.json<Transcript>() : null;
}

/** Which step a failed episode picks up from: whatever it had not finished. */
export async function resumeStep(env: { MEDIA: R2Bucket }, row: EpisodeRow): Promise<Step> {
  if (await env.MEDIA.head(transcriptKey(row.id))) return "highlights";
  return row.assembly_id ? "poll" : "transcribe";
}

/**
 * A signed link in production, because sending a large file from a Worker fails with a 413.
 * AssemblyAI can't open a link to a laptop, so local dev uploads the file.
 */
async function audioUrlFor(env: PipelineEnv, key: string, row: EpisodeRow, origin?: string): Promise<string> {
  if (origin && env.WORKOS_COOKIE_PASSWORD && new URL(origin).hostname !== "localhost") {
    if (!(await env.MEDIA.head(row.media_key))) throw new Error("The uploaded file is missing");
    return `${origin}${PREFIX}${signMediaLink(env.WORKOS_COOKIE_PASSWORD, row.id)}`;
  }
  const media = await env.MEDIA.get(row.media_key);
  if (!media) throw new Error("The uploaded file is missing");
  return uploadMedia(key, media.body, media.size);
}

async function transcribe(env: PipelineEnv, row: EpisodeRow, origin?: string) {
  if (!env.ASSEMBLYAI_API_KEY) throw new Error("ASSEMBLYAI_API_KEY isn't set");
  await setStatus(env.DB, row.id, "transcribing", { error: null });
  const assemblyId = await startTranscript(env.ASSEMBLYAI_API_KEY, await audioUrlFor(env, env.ASSEMBLYAI_API_KEY, row, origin));
  await setStatus(env.DB, row.id, "transcribing", { assembly_id: assemblyId });
  await env.PIPELINE.send({ episodeId: row.id, step: "poll" }, { delaySeconds: POLL_SECONDS });
}

async function poll(env: PipelineEnv, row: EpisodeRow) {
  if (!env.ASSEMBLYAI_API_KEY) throw new Error("ASSEMBLYAI_API_KEY isn't set");
  if (!row.assembly_id) throw new Error("The transcript was never started");
  const state = await checkTranscript(env.ASSEMBLYAI_API_KEY, row.assembly_id);
  if (state.status === "failed") {
    await setStatus(env.DB, row.id, "transcribing", { assembly_id: null });
    throw new Error(`AssemblyAI couldn't transcribe this: ${state.reason}`);
  }
  if (state.status === "waiting") {
    await env.PIPELINE.send({ episodeId: row.id, step: "poll" }, { delaySeconds: POLL_SECONDS });
    return;
  }
  await env.MEDIA.put(transcriptKey(row.id), JSON.stringify(state.transcript), { httpMetadata: { contentType: "application/json" } });
  await setStatus(env.DB, row.id, "finding_highlights", { duration_ms: state.transcript.durationMs, language: state.transcript.language });
  await env.PIPELINE.send({ episodeId: row.id, step: "highlights" });
}

async function highlights(env: PipelineEnv, row: EpisodeRow) {
  const transcript = await loadTranscript(env, row.id);
  if (!transcript) throw new Error("The transcript is missing");
  await setStatus(env.DB, row.id, "finding_highlights", { error: null });
  const found = await findHighlights(env, transcript.words);

  // Replaces any earlier automatic picks; highlights and chapters a person made or edited are theirs to keep.
  const at = now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM chapters WHERE episode_id = ?").bind(row.id),
    env.DB.prepare("DELETE FROM highlights WHERE episode_id = ? AND source = 'auto' AND text_edited = 0").bind(row.id),
    ...found.chapters.map((c) =>
      env.DB.prepare("INSERT INTO chapters (id, episode_id, start_ms, title, summary) VALUES (?, ?, ?, ?, ?)").bind(newId(), row.id, c.startMs, c.title, c.summary),
    ),
    ...found.highlights.map((h, i) =>
      env.DB
        .prepare(
          "INSERT INTO highlights (id, episode_id, start_ms, end_ms, text, speaker, reason, score, source, colour, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'auto', ?, ?, ?)",
        )
        .bind(newId(), row.id, h.startMs, h.endMs, h.text, h.speaker, h.reason, h.score, i, at, at),
    ),
  ]);
  await setStatus(env.DB, row.id, "ready", { error: null });
}

const steps = { transcribe, poll, highlights };

export async function runStep(env: PipelineEnv, message: PipelineMessage) {
  const row = await getEpisodeById(env.DB, message.episodeId);
  if (!row) return; // Deleted while it waited.
  try {
    await steps[message.step](env, row, message.origin);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error("Pipeline step failed", message.step, row.id, reason);
    await setStatus(env.DB, row.id, "failed", { error: reason });
  }
}

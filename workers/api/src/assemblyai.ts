import type { Transcript } from "@day39/core";

const API = "https://api.assemblyai.com/v2";

async function call<T>(key: string, path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(API + path, { ...init, headers: { authorization: key, ...init.headers } });
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new Error(`AssemblyAI ${path.split("/")[1]} failed (${response.status}): ${body?.error ?? "no answer"}`);
  return body;
}

/**
 * Streams the media to AssemblyAI's own storage and starts a transcript with speaker labels. Uploading rather
 * than sending a URL means AssemblyAI never needs to reach our bucket, which also works on a laptop.
 */
export async function startTranscript(key: string, media: ReadableStream, size: number): Promise<string> {
  const { upload_url } = await call<{ upload_url: string }>(key, "/upload", {
    method: "POST",
    headers: { "content-type": "application/octet-stream", "content-length": String(size) },
    body: media,
  });
  const { id } = await call<{ id: string }>(key, "/transcript", {
    method: "POST",
    headers: { "content-type": "application/json" },
    // Speaker labels split lines at a change of speaker, so a quote doesn't run from a question into its answer.
    body: JSON.stringify({ audio_url: upload_url, speaker_labels: true, language_detection: true }),
  });
  return id;
}

interface AssemblyTranscript {
  status: "queued" | "processing" | "completed" | "error";
  error?: string;
  language_code?: string;
  audio_duration?: number;
  words?: { text: string; start: number; end: number; speaker: string | null }[];
}

export type TranscriptState = { done: false } | { done: true; transcript: Transcript };

export async function checkTranscript(key: string, id: string): Promise<TranscriptState> {
  const t = await call<AssemblyTranscript>(key, `/transcript/${id}`);
  if (t.status === "error") throw new Error(`AssemblyAI couldn't transcribe this: ${t.error ?? "unknown error"}`);
  if (t.status !== "completed") return { done: false };
  const words = (t.words ?? []).map((w) => ({ text: w.text, start: w.start, end: w.end, speaker: w.speaker ?? "" }));
  if (!words.length) throw new Error("AssemblyAI heard no speech in this file");
  return {
    done: true,
    transcript: { language: t.language_code ?? null, durationMs: Math.round((t.audio_duration ?? 0) * 1000) || words.at(-1)!.end, words },
  };
}

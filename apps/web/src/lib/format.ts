import type { EpisodeStatus } from "@day39/core";

/** `m:ss`, or `h:mm:ss` past an hour. */
export function time(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export const seconds = (ms: number) => `${Math.round(ms / 100) / 10}s`;

export function bytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 ** 3) return `${Math.round(n / 1024 / 1024)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

export const STATUS: Record<EpisodeStatus, string> = {
  uploading: "Uploading",
  queued: "Waiting to transcribe",
  transcribing: "Transcribing",
  finding_highlights: "Finding chapters and highlights",
  ready: "Ready",
  failed: "Failed",
};

export const isWorking = (s: EpisodeStatus) => s === "queued" || s === "transcribing" || s === "finding_highlights";

/** A file name from a title: lowercase words joined with hyphens. */
export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "episode";

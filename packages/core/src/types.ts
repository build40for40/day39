// The shapes the API sends and the editor reads.

export type EpisodeStatus = "uploading" | "queued" | "transcribing" | "finding_highlights" | "ready" | "failed";

export interface Episode {
  id: string;
  title: string;
  mediaKind: "audio" | "video";
  mediaType: string;
  sizeBytes: number;
  durationMs: number | null;
  status: EpisodeStatus;
  error: string | null;
  language: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Chapter {
  id: string;
  title: string;
  summary: string;
  startMs: number;
  /** Computed: the next chapter's start, or the end of the episode. */
  endMs: number;
}

export interface Highlight {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  speaker: string;
  /** Why Claude picked it. Empty for one a person made. */
  reason: string;
  /** Out of 10, from the stranger review. Null for one a person made. */
  score: number | null;
  source: "auto" | "user";
  /** True once a person has typed over the text, so retiming it keeps their words. */
  textEdited: boolean;
  /** Index into the card palette. */
  colour: number;
  /** What a person chose instead of that colour: "#rrggbb" or "photo:<id>". See background.ts. */
  background: string | null;
}

export interface EpisodeDetail {
  episode: Episode;
  chapters: Chapter[];
  highlights: Highlight[];
}

/** The transcript file the API keeps beside the media. */
export interface Transcript {
  language: string | null;
  durationMs: number;
  words: import("./transcript.ts").Word[];
}

/** AssemblyAI's upload endpoint takes 2.2 GB at most. */
export const MAX_UPLOAD_BYTES = 2 * 1024 ** 3;
export const MAX_UPLOAD_LABEL = "2 GB";
/** Finished uploads each person gets in a rolling window. Deleting an episode doesn't give one back. */
export const MAX_EPISODES = 5;
export const EPISODE_WINDOW_DAYS = 30;

/** Background colours for cards and audiograms, taken in turn until a person picks another. Each is dark enough for white text. */
export const PALETTE = ["#E3121E", "#1F3A93", "#0F766E", "#6D28D9", "#C2410C", "#1E293B"] as const;

/** Clips shorter or longer than this aren't worth posting. The card is still made. */
export const MIN_CLIP_MS = 3_000;
export const MAX_CLIP_MS = 90_000;

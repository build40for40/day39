import type { Chapter, Highlight } from "./types.ts";
import { buildCaptions, subtitles, type Caption, type Word } from "./transcript.ts";

function stamp(ms: number, sep: "," | "."): string {
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor(ms / 60_000) % 60;
  const s = Math.floor(ms / 1000) % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(Math.floor(ms % 1000), 3)}`;
}

export function toSrt(captions: Caption[]): string {
  return captions.map((c, i) => `${i + 1}\n${stamp(c.start, ",")} --> ${stamp(c.end, ",")}\n${c.text}\n`).join("\n");
}

export function toVtt(captions: Caption[]): string {
  return "WEBVTT\n\n" + captions.map((c) => `${stamp(c.start, ".")} --> ${stamp(c.end, ".")}\n${c.text}\n`).join("\n");
}

/** The whole episode's subtitles as SRT. */
export const transcriptSrt = (words: Word[]) => toSrt(subtitles(words));
export const transcriptVtt = (words: Word[]) => toVtt(subtitles(words));

/** A clip's captions, timed from the start of the clip. */
export function clipSrt(words: Word[], clipStartMs: number): string {
  return toSrt(buildCaptions(words).map((c) => ({ ...c, start: Math.max(0, c.start - clipStartMs), end: c.end - clipStartMs })));
}

/** Plain text, one paragraph per change of speaker. */
export function transcriptText(words: Word[]): string {
  const out: string[] = [];
  let current = "";
  words.forEach((w, i) => {
    if (i > 0 && w.speaker !== words[i - 1]!.speaker) {
      out.push(current);
      current = "";
    }
    current += (current ? " " : "") + w.text;
  });
  if (current) out.push(current);
  return out.join("\n\n") + "\n";
}

/** `m:ss` or `h:mm:ss`, as YouTube writes chapter times. */
export function chapterTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/**
 * Chapters as a YouTube description lists them. YouTube wants the first at 0:00, so the first chapter is
 * written from 0:00 whatever its start.
 */
export function youtubeChapters(chapters: Chapter[]): string {
  return chapters.map((c, i) => `${chapterTime(i === 0 ? 0 : c.startMs)} ${c.title}`).join("\n") + "\n";
}

export function highlightsCsv(highlights: Highlight[], chapterTitle: (ms: number) => string): string {
  const cell = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const rows = highlights.map((h) =>
    [chapterTime(h.startMs), chapterTime(h.endMs), ((h.endMs - h.startMs) / 1000).toFixed(1), chapterTitle(h.startMs), h.text, h.score, h.source, h.reason]
      .map(cell)
      .join(","),
  );
  return ["start,end,seconds,chapter,text,score,source,reason", ...rows].join("\n") + "\n";
}

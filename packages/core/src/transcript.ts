// The transcript logic shared by the API and the editor.

/** One transcribed word, in milliseconds from the start of the media. */
export interface Word {
  text: string;
  start: number;
  end: number;
  /** AssemblyAI's speaker label (A, B, …), or "" when there is none. */
  speaker: string;
}

/** A numbered line of the transcript as Claude reads it: a sentence, or a run of words by one speaker. */
export interface Line {
  id: number;
  speaker: string;
  start: number;
  end: number;
  text: string;
  firstWord: number;
  lastWord: number;
}

/** A few words shown together, as a subtitle or a clip's caption. */
export interface Caption {
  text: string;
  start: number;
  end: number;
}

/** A line is capped when someone talks a long time without a full stop, so quotes can still be pointed at. */
const MAX_LINE_WORDS = 60;
/** Claude often names a quote's last line a little early, so matching runs this many lines past it. */
const END_LINE_SLACK = 3;

export function endsSentence(word: string): boolean {
  const w = word.replace(/["')\]”’]+$/, "");
  return w.endsWith(".") || w.endsWith("?") || w.endsWith("!");
}

function endsPhrase(word: string): boolean {
  return endsSentence(word) || word.replace(/["')\]”’]+$/, "").endsWith(",");
}

/** Splits the words into numbered lines at a change of speaker, after a sentence ends, or at MAX_LINE_WORDS. */
export function buildLines(words: Word[]): Line[] {
  const lines: Line[] = [];
  words.forEach((w, i) => {
    const last = lines.at(-1);
    const startNew =
      !last || w.speaker !== last.speaker || endsSentence(words[i - 1]!.text) || last.lastWord - last.firstWord + 1 >= MAX_LINE_WORDS;
    if (startNew) {
      lines.push({ id: lines.length + 1, speaker: w.speaker, start: w.start, end: w.end, text: w.text, firstWord: i, lastWord: i });
      return;
    }
    last.text += " " + w.text;
    last.end = w.end;
    last.lastWord = i;
  });
  return lines;
}

/** Milliseconds as hh:mm:ss. */
export function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

/** The transcript as Claude reads it: `[413] 00:41:15 B: Honestly? I'd have sold him in January.` */
export function formatTranscript(lines: Line[]): string {
  return lines.map((l) => `[${l.id}] ${clock(l.start)} ${l.speaker || "?"}: ${l.text}\n`).join("");
}

/** Lowercase words of letters and digits, so "Honestly? I'd" and "honestly id" compare equal. */
export function tokens(text: string): string[] {
  return text
    .split(/\s+/)
    .map((f) => f.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
}

/**
 * Finds the quote's words from line `startLine` on and returns its first and last word's index. Every word
 * must be there in order (case and punctuation aside): a reworded quote is rejected rather than timed
 * against the wrong audio.
 */
export function matchQuote(text: string, startLine: number, endLine: number, lines: Line[], words: Word[]): [number, number] | null {
  if (startLine < 1 || endLine < startLine || endLine > lines.length) return null;
  const want = tokens(text);
  if (!want.length) return null;
  const first = lines[startLine - 1]!.firstWord;
  const last = lines[Math.min(endLine + END_LINE_SLACK, lines.length) - 1]!.lastWord;

  const have: { text: string; word: number }[] = [];
  for (let i = first; i <= last; i++) for (const t of tokens(words[i]!.text)) have.push({ text: t, word: i });

  for (let s = 0; s + want.length <= have.length; s++) {
    if (want.every((t, k) => have[s + k]!.text === t)) return [have[s]!.word, have[s + want.length - 1]!.word];
  }
  return null;
}

/** A capital first letter, and "…" when the last word stops part way through a sentence. */
export function tidyQuote(text: string, lastWord: string): string {
  let t = text.trim();
  if (!t) return t;
  t = t[0]!.toUpperCase() + t.slice(1);
  if (!endsSentence(lastWord)) t = t.replace(/[,;:\-–—\s]+$/, "") + "…";
  return t;
}

/** The index of the first word ending after `start` and of the last word starting before `end`, or null. */
export function wordRange(words: Word[], start: number, end: number): [number, number] | null {
  let first = -1;
  let last = -1;
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w.end > start && w.start < end) {
      if (first === -1) first = i;
      last = i;
    } else if (w.start >= end) break;
  }
  return first === -1 ? null : [first, last];
}

/** The tidied text the words between `start` and `end` say, and who says the first of them. */
export function textBetween(words: Word[], start: number, end: number): { text: string; speaker: string } {
  const range = wordRange(words, start, end);
  if (!range) return { text: "", speaker: "" };
  const [first, last] = range;
  const said = words.slice(first, last + 1).map((w) => w.text).join(" ");
  return { text: tidyQuote(said, words[last]!.text), speaker: words[first]!.speaker };
}

/**
 * Groups words into captions of up to `maxWords`, ending one early after punctuation. Each caption stays up
 * until the next starts, so the screen is never blank mid-sentence.
 */
export function buildCaptions(words: Word[], maxWords = 4): Caption[] {
  const captions: Caption[] = [];
  let count = 0;
  words.forEach((w, i) => {
    const last = captions.at(-1);
    if (!last || count === maxWords || endsPhrase(words[i - 1]!.text)) {
      captions.push({ text: w.text, start: w.start, end: w.end });
      count = 1;
      return;
    }
    last.text += " " + w.text;
    last.end = w.end;
    count++;
  });
  return holdCaptions(captions);
}

/** Holds each caption until the next starts; a pause over two seconds leaves the screen blank instead. */
function holdCaptions(captions: Caption[]): Caption[] {
  for (let i = 0; i + 1 < captions.length; i++) {
    const next = captions[i + 1]!;
    if (next.start - captions[i]!.end < 2000) captions[i]!.end = next.start;
  }
  return captions;
}

/** Subtitles for the whole episode: longer captions than a clip's, never across a change of speaker. */
export function subtitles(words: Word[]): Caption[] {
  const out: Caption[] = [];
  let run: Word[] = [];
  const flush = () => {
    if (run.length) out.push(...buildCaptions(run, 10));
    run = [];
  };
  words.forEach((w, i) => {
    if (i > 0 && w.speaker !== words[i - 1]!.speaker) flush();
    run.push(w);
  });
  flush();
  return holdCaptions(out);
}

/** The caption on screen at `ms`, by binary search. */
export function captionAt(captions: Caption[], ms: number): Caption | null {
  let lo = 0;
  let hi = captions.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = captions[mid]!;
    if (ms < c.start) hi = mid - 1;
    else if (ms >= c.end) lo = mid + 1;
    else return c;
  }
  return null;
}

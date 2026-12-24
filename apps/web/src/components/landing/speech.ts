export interface Beat {
  syllables: number;
  start: number;
  end: number;
}

export interface Phrase {
  speaker: number;
  start: number;
  end: number;
  beats: Beat[];
}

const SYLLABLE = 0.185;
const BREATH = 0.39;

/** Someone talking from `start`: the syllables in each beat, where 0 is a breath. */
export function phrase(speaker: number, start: number, rhythm: number[]): Phrase {
  const beats: Beat[] = [];
  let at = start;
  for (const syllables of rhythm) {
    const end = at + (syllables ? syllables * SYLLABLE : BREATH);
    if (syllables) beats.push({ syllables, start: at, end });
    at = end + 0.03;
  }
  return { speaker, start, end: beats.at(-1)!.end, beats };
}

const wobble = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Loudness from 0 to 1 at `rate` samples a second: a peak per syllable, falling away through each phrase, near silence between. */
export function loudness(phrases: Phrase[], duration: number, rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(duration * rate)).map((_, i) => 0.012 + 0.012 * wobble(i));
  for (const p of phrases) {
    const gain = p.speaker ? 0.7 : 1;
    p.beats.forEach((b, bi) => {
      for (let s = 0; s < b.syllables; s++) {
        const from = b.start + s * SYLLABLE;
        const fall = 1 - 0.32 * ((from - p.start) / (p.end - p.start));
        const stress = (s === 0 ? 1 : 0.68) * (b.syllables > 1 ? 1 : 0.85);
        const peak = gain * fall * stress * (0.5 + 0.5 * wobble(from * 9 + bi));
        for (let i = Math.floor(from * rate); i < (from + SYLLABLE * 1.15) * rate && i < out.length; i++) {
          const x = Math.max(0, (i / rate - from) / (SYLLABLE * 1.15));
          const shape = Math.min(1, x / 0.22) * Math.pow(1 - Math.max(0, x - 0.22) / 0.78, 0.85);
          out[i] = Math.max(out[i]!, Math.min(1, peak * shape * (0.82 + 0.18 * wobble(i))));
        }
      }
    });
  }
  return out;
}

/** A whole conversation seen from far away, one height from 0 to 1 per bar: long and short turns, a louder and a quieter voice, breaths and silences. */
export function conversation(count: number): number[] {
  const out: number[] = [];
  let voice = 0;
  for (let turn = 0; out.length < count; turn++) {
    const length = 3 + Math.floor(wobble(turn * 3.1) ** 2 * 34);
    const gain = (voice ? 0.5 : 0.8) * (0.7 + 0.45 * wobble(turn * 7.7));
    let drift = wobble(turn);
    for (let i = 0; i < length; i++) {
      const n = turn * 41 + i;
      drift += (wobble(n * 1.7) - 0.5) * 0.5;
      drift = Math.min(1, Math.max(0.15, drift));
      const breath = wobble(n * 5.3) > 0.88 ? 0.25 : 1;
      out.push(Math.min(1, gain * breath * (0.35 + 0.75 * drift) * (0.6 + 0.5 * wobble(n * 2.9))));
    }
    const silence = wobble(turn * 9.1) > 0.72 ? 3 : 1;
    for (let i = 0; i < silence; i++) out.push(0.03);
    if (wobble(turn * 4.3) > 0.22) voice = 1 - voice;
  }
  return out.slice(0, count);
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const nearest = (phrases: Phrase[], t: number) =>
  phrases.reduce((best, p, i) => {
    const gap = (q: Phrase) => Math.max(q.start - t, t - q.end, 0);
    return gap(p) < gap(phrases[best]!) ? i : best;
  }, 0);

/** Maps a 0 to 1 sweep onto the episode, slowing down over each phrase so it's easy to land on one. */
export function sweep(phrases: Phrase[], s: number): number {
  const mids = phrases.map((p) => (p.start + p.end) / 2);
  const at = Math.min(1, Math.max(0, s)) * (mids.length - 1);
  const i = Math.min(mids.length - 2, Math.floor(at));
  const x = at - i;
  const eased = x * x * (3 - 2 * x);
  return mids[i]! + (mids[i + 1]! - mids[i]!) * (0.25 * x + 0.75 * eased);
}

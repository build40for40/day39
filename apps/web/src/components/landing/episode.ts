export interface Phrase {
  /** Where the phrase starts and ends along the recording, 0 to 1. */
  from: number;
  to: number;
}

const STARTS_AT = 23 * 60_000 + 8_000;
const BINS = 1024;

/** The rhythm of each phrase: the syllables in each word, with 0 for a pause. */
const RHYTHM = [
  [1, 2, 1, 2, 0, 1, 4, 2],
  [2, 1, 1, 1, 1, 0, 1, 1, 1, 2, 1],
  [3, 1, 1, 1, 1, 2, 1, 3, 1],
  [1, 1, 1, 3, 1, 2, 0, 1, 1, 1, 1],
  [1, 1, 2, 1, 1, 0, 1, 1, 1, 2, 2],
];

const wobble = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

function record() {
  const beats: { at: number; length: number; level: number }[] = [];
  const spoken: { start: number; end: number }[] = [];
  let ms = 500;
  for (const words of RHYTHM) {
    const start = ms;
    let end = ms;
    words.forEach((syllables, w) => {
      if (!syllables) ms += 200;
      const weight = syllables === 1 && wobble(beats.length + 0.3) < 0.45 ? 0.55 : 1;
      for (let k = 0; k < syllables; k++) {
        const length = 150 + 70 * wobble(beats.length);
        const breath = 1 - 0.35 * (w / words.length);
        beats.push({ at: ms, length, level: weight * (k === 0 ? 1 : 0.62) * breath * (0.6 + 0.4 * wobble(beats.length + 0.5)) });
        ms += length;
      }
      end = ms;
      ms += 45;
    });
    spoken.push({ start, end });
    ms += 520;
  }
  return { beats, spoken, length: ms };
}

const { beats, spoken, length } = record();

export const LENGTH_MS = length;

export const phrases: Phrase[] = spoken.map(({ start, end }) => ({ from: (start - 90) / length, to: (end + 90) / length }));

/** Loudness along the recording, two values a bin: the syllables, then the phrases they add up to. */
export const loudness = (() => {
  const out = new Float32Array(BINS * 2);
  for (const b of beats) {
    const centre = ((b.at + b.length * 0.42) / length) * BINS;
    const width = (b.length / length) * BINS * 0.44;
    for (let i = Math.max(0, Math.floor(centre - width * 3)); i < Math.min(BINS, centre + width * 3); i++) {
      const v = b.level * Math.exp(-(((i - centre) / width) ** 2)) * (0.68 + 0.32 * wobble(i));
      out[i * 2] = Math.max(out[i * 2]!, v);
    }
  }
  for (let i = 0; i < BINS; i++) {
    let sum = 0;
    let weight = 0;
    for (let k = -14; k <= 14; k++) {
      const w = Math.exp(-((k / 7) ** 2));
      sum += w * (out[(i + k) * 2] ?? 0);
      weight += w;
    }
    out[i * 2 + 1] = sum / weight;
  }
  return out;
})();

export function loudAt(s: number, channel: 0 | 1 = 0) {
  if (s <= 0 || s >= 1) return 0;
  return loudness[Math.min(BINS - 1, Math.floor(s * BINS)) * 2 + channel]!;
}

/** The phrase at a point along the recording, or the closest one in a pause. */
export function phraseAt(s: number) {
  const gaps = phrases.map((p) => Math.max(p.from - s, s - p.to, 0));
  return gaps.indexOf(Math.min(...gaps));
}

export const timecode = (s: number) => {
  const seconds = Math.floor((STARTS_AT + Math.min(1, Math.max(0, s)) * length) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

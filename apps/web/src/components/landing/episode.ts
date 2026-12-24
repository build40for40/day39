import { conversation, loudness, phrase, type Phrase } from "./speech.ts";

export const DURATION = 42;
export const RATE = 100;
export const FIRST = 3;

/** The sample conversation: who speaks, from when, and the syllables in each beat of it. */
export const phrases = [
  phrase(1, 1, [1, 1, 3, 1, 2, 2, 1]),
  phrase(0, 6.4, [3, 0, 1, 1, 1, 1, 1, 1, 3]),
  phrase(1, 11.4, [1, 1, 1, 1, 1, 1, 1, 1, 1, 2]),
  phrase(0, 16.6, [3, 1, 1, 1, 1, 1, 1, 1, 1, 3, 1, 1, 2]),
  phrase(1, 22.6, [1, 1, 1, 1, 1, 2, 3, 1]),
  phrase(0, 27.4, [1, 1, 1, 3, 1, 3, 0, 1, 1, 1, 1, 1]),
  phrase(1, 33, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
  phrase(0, 37.6, [1, 1, 1, 0, 1, 1, 1, 1, 1, 3]),
];

/** Where the footage cuts from one speaker to the other: halfway through each silence. */
export const cuts = [0, ...phrases.slice(1).map((p, i) => (phrases[i]!.end + p.start) / 2), DURATION];

export const level = loudness(phrases, DURATION, RATE);

/** The whole episode, as the last screen shows it. */
export const whole = conversation(256);

/** Which of a speaker's four poses goes with this moment: a gesture to open, lips closing and opening through the line, a pause at the end. */
export function pose(p: Phrase, time: number): number {
  const spoken = p.beats.filter((w) => w.start <= time).length;
  if (time > p.beats.at(-1)!.start) return 3;
  if (spoken <= p.beats.length * 0.35) return 0;
  return spoken % 2 ? 1 : 2;
}

/** Where a speaker's face sits across their shot, from 0 to 1. */
export const faceOf = (speaker: number) => (speaker ? 0.57 : 0.42);

/** The moments found in the whole episode: which phrase each one is, where it falls along the last screen's waveform, and its loudest point. */
export const found = [
  { phrase: 1, from: 0.07, to: 0.19 },
  { phrase: 3, from: 0.31, to: 0.45 },
  { phrase: 5, from: 0.555, to: 0.69 },
  { phrase: 6, from: 0.81, to: 0.93 },
].map((f) => ({ ...f, peak: Math.max(...whole.slice(Math.floor(f.from * whole.length), Math.ceil(f.to * whole.length))) }));

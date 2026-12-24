/**
 * How two people talk, with nothing said: each digit is a stressed word of that many syllables, each dash a small word
 * like "the", and the marks are pauses. They take turns, and one turn is worth a clip.
 */
const RHYTHM = ["21.-2-2,----1.", "-2,3.2111.", "--1--11.", "311.31-1.---1.", "1--121."];
const WORTH_IT = 3;

interface Syllable {
  at: number;
  long: number;
  loud: number;
}

/** A stretch of the episode, in seconds. */
export interface Stretch {
  from: number;
  to: number;
}

/** Syllables run into words, phrases fade as the breath runs out, and people pause between turns. */
function speak() {
  const syllables: Syllable[] = [];
  const turns: Stretch[] = [];
  let at = 0.5;
  RHYTHM.forEach((rhythm, turn) => {
    const host = turn % 2 === 0;
    const from = at;
    let to = at;
    let breath = 1;
    for (const mark of rhythm) {
      if (mark === "," || mark === ".") {
        at += mark === "," ? 0.2 : 0.42;
        if (mark === ".") breath = 1;
        continue;
      }
      const count = Number(mark) || 1;
      const weight = (mark === "-" ? 0.55 : 1) * (host ? 0.72 : 1) * breath;
      for (let i = 0; i < count; i++) {
        const long = (i === count - 1 ? 0.21 : 0.17) * (host ? 0.92 : 1.3);
        syllables.push({ at, long, loud: weight * (i === 0 ? 1 : 0.62) * (0.82 + 0.18 * Math.sin(syllables.length * 2.4)) });
        at += long;
      }
      to = at;
      breath = Math.max(0.6, breath * 0.95);
      at += 0.035;
    }
    turns.push({ from, to });
    at += 0.3;
  });
  return { turns, syllables, seconds: at };
}

const spoken = speak();
export const SECONDS = spoken.seconds;

/** The stretch worth a clip, before anyone trims it. */
export const MOMENT = spoken.turns[WORTH_IT]!;

/** The page plays a few seconds from the middle of a longer episode. */
const STARTS_AT = 24 * 60 + 10;

/** A time in the episode as minutes and seconds, with tenths when they matter. */
export function clock(seconds: number, digits = 0): string {
  const at = STARTS_AT + seconds;
  const whole = digits ? Math.round(at * 10) / 10 : Math.floor(at);
  return `${Math.floor(whole / 60)}:${(whole % 60).toFixed(digits).padStart(digits ? 4 : 2, "0")}`;
}

/** How loud the voice is at a time, from 0 to 1. */
export function loudness(t: number): number {
  let loud = 0;
  for (const s of spoken.syllables) {
    const into = (t - s.at + 0.02) / (s.long + 0.05);
    if (into > 0 && into < 1) loud = Math.max(loud, s.loud * Math.sin(Math.PI * into ** 0.6));
  }
  return loud;
}

/** The loudest the voice gets in a stretch, which is what one line of a waveform shows. */
export function peak(from: number, to: number): number {
  let loud = 0;
  for (let i = 0; i <= 4; i++) loud = Math.max(loud, loudness(from + ((to - from) * i) / 4));
  return loud;
}

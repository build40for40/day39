import { peak, SECONDS } from "./episode.ts";

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Words the light stays clear of. `wide` ones press the lines down across the room. */
export interface Words extends Box {
  wide?: boolean;
}

export interface Line {
  /** Where it stands across the room: 0 is the left edge of the screen and the start of the episode, 1 the right and the end. */
  u: number;
  depth: number;
  /** How loud the episode is here. */
  loud: number;
  /** Standing behind the main wall. */
  echo: boolean;
  seed: number;
}

/** What one line looks like this frame, in CSS pixels. */
export interface Beam {
  x: number;
  base: number;
  up: number;
  trail: number;
  down: number;
  width: number;
  soft: number;
  glow: number;
  warm: number;
  seed: number;
}

export const FOCUS = 13;

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** How far open a clip is, from its left edge to its right, once its lines are in place. */
export const opened = (lift: number) => smooth(0.5, 0.95, lift);

function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** The episode as a wall of lines, one for each slice of it in order, with fainter copies standing further back. */
export function buildLines(count: number): Line[] {
  const next = random(4039);
  const line = (u: number, slice: number, depth: number, tall: number): Line => ({
    u,
    depth,
    loud: tall * peak((u - slice / 2) * SECONDS, (u + slice / 2) * SECONDS),
    echo: depth > FOCUS,
    seed: next(),
  });
  const span = 1.4;
  const wall = Array.from({ length: count }, (_, i) => line(-0.2 + ((i + 0.5) / count) * span, span / count, FOCUS, 1));
  const behind = Array.from({ length: Math.round(count * 0.6) }, () => line(-0.2 + next() * span, 0.02, lerp(17, 32, next()), 0.7 + 0.8 * next()));
  return [...wall, ...behind];
}

const EDGE = 110;

/** How far a line may reach up and down from its base before it would run behind words. */
export function clearOf(words: Words[], x: number, base: number, gap = 26): { up: number; down: number } {
  let up = Infinity;
  let down = Infinity;
  for (const w of words) {
    const beside = Math.max(w.left - gap - x, x - w.right - gap, 0);
    const edge = w.wide ? EDGE * 6 : EDGE;
    if (beside > edge) continue;
    const ease = (beside / edge) ** 2 * 900;
    if (w.top < base && w.bottom > base) up = down = Math.min(up, down, ease);
    else if (w.bottom <= base) up = Math.min(up, Math.max(0, base - w.bottom - gap) + ease);
    else down = Math.min(down, Math.max(0, w.top - gap - base) + ease);
  }
  return { up, down };
}

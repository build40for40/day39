import { loudAt } from "./episode.ts";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Point = [number, number];

/** Where the voice hangs in the room. Lengths are fractions of the screen's height, from its top left. */
export interface Pose {
  /** How far the arch has unrolled into a waveform. */
  unrolled: number;
  /** The curve from the speaker's mouth to the corner of the clip, and how wide the ribbon is on it. */
  arch: Point[];
  size: number;
  /** The recording is one line that slides along the arch: `at` is the point of it that sits on the clip's corner. */
  at: number;
  /** How much of the recording the arch holds, and how much the clip's edge holds. */
  span: number;
  held: number;
  edge: { x: number; y: number; w: number };
  /** The flat waveform. `w` is the width of the whole recording, and `middle` the point of it at the centre of `x`. */
  wave: { x: number; y: number; w: number; h: number; middle: number };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const wrap = (s: number) => s - Math.floor(s);

/** A smooth curve through points, at 0 to 1 of the way along. */
export function curve(points: Point[], q: number): Point {
  const last = points.length - 1;
  const at = Math.min(0.9999, Math.max(0, q)) * last;
  const i = Math.floor(at);
  const t = at - i;
  const [a, b, c, d] = [points[Math.max(0, i - 1)]!, points[i]!, points[i + 1]!, points[Math.min(last, i + 2)]!];
  return [0, 1].map(
    (k) => 0.5 * (2 * b[k]! + (c[k]! - a[k]!) * t + (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]!) * t * t + (3 * b[k]! - a[k]! - 3 * c[k]! + d[k]!) * t * t * t),
  ) as Point;
}

/** Where a point of the recording is on screen. `u` runs across the ribbon. The vertex shader in light.ts does the same sum. */
export function place(s: number, u: number, pose: Pose): Point {
  const x = s - pose.at;
  const q = 1 - x / pose.span;
  let [px, py] = curve(pose.arch, q);
  if (x > 0) {
    const [ax, ay] = curve(pose.arch, q - 0.004);
    const [bx, by] = curve(pose.arch, q + 0.004);
    const d = Math.hypot(bx - ax, by - ay) + 1e-6;
    const wide = u * pose.size * smooth(0, 0.07, x) * mix(0.1, 1, smooth(0.02, 0.3, q));
    px += (-(by - ay) / d) * wide;
    py += ((bx - ax) / d) * wide;
  } else {
    px = pose.edge.x + pose.edge.w * (1 + x / pose.held);
    py = pose.edge.y;
  }

  const flat = smooth(0, 1, pose.unrolled);
  return [mix(px, pose.wave.x + (wrap(s) - pose.wave.middle) * pose.wave.w, flat), mix(py, pose.wave.y + u * pose.wave.h, flat)];
}

/** How far the ribbon spreads at a point, from the loudness there. */
export const spread = (s: number, channel: 0 | 1) => 0.02 + loudAt(wrap(s), channel) * (channel ? 1.5 : 1);

/** The point of the recording closest to a spot on screen, and how far away it is. */
export function nearest(x: number, y: number, pose: Pose) {
  let best = { s: 0, distance: Infinity };
  for (let i = 0; i <= 200; i++) {
    const s = pose.at + (pose.span * i) / 200;
    const [px, py] = place(s, 0, pose);
    const distance = Math.hypot(px - x, py - y);
    if (distance < best.distance) best = { s: wrap(s), distance };
  }
  return best;
}

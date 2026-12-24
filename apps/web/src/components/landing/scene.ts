import { loudness, MOMENT, SECONDS } from "./episode.ts";
import { CROWD, RECORDING } from "./photos.ts";
import { buildLines, clamp, clearOf, FOCUS, lerp, opened, smooth, type Beam, type Box, type Line, type Words } from "./room.ts";

/** Everything a renderer needs for one frame, in CSS pixels. */
export interface Frame {
  width: number;
  height: number;
  time: number;
  horizon: number;
  reflect: number;
  /** How far apart the lines stand, so their glow can't pile up into fog. */
  spacing: number;
  beams: Beam[];
  /** The two people recording, with the bottom of the photo at y. */
  person: { x: number; y: number; width: number; alpha: number; light: number; there: number };
  /** The hero's floor has faded to night by here. */
  floor: number;
  crowd: { y: number; width: number; alpha: number };
  /** The yellow line's top end. */
  playhead: { x: number; top: number };
  cut: { left: number; right: number };
}

export interface Stage {
  width: number;
  height: number;
  /** 0 hero, 1.75 to 2.15 a moment picked out of it, 2.65 to 4 its clip, 5 the crowd. */
  act: number;
  words: Words[];
  /** Reflections on the hero's floor fade out above this. */
  floor: number;
  /** Seconds into the episode: where the playhead is, and what's being heard. */
  playhead: number;
  heard: number;
  /** The moment being cut out, and how far along that is in the hero. */
  cut: { from: number; to: number; lift: number; closing: boolean };
  /** The frame of the hero's clip. */
  frame: Box;
  /** Where the moment rests beside what it became. */
  strip: Box;
  /** The timecode is up, on top of the playhead. */
  scrubbing: boolean;
  pointer: { x: number; y: number } | null;
}

interface Pose {
  horizon: number;
  eye: number;
  push: number;
  wave: number;
  bright: number;
}

const WALL: Pose = { horizon: 0.67, eye: 1.7, push: 0, wave: 0, bright: 1.3 };
const EPISODE: Pose = { horizon: 0.57, eye: 0, push: 1, wave: 1, bright: 1 };
const CLOSE: Pose = { horizon: 0.57, eye: 0, push: 7.2, wave: 1, bright: 1 };
const STAGE: Pose = { horizon: 0.79, eye: 1.7, push: -2, wave: 0, bright: 1.3 };
/** Where the last clip's lines are dark and the closing wall takes over, so the two are never drawn together. */
const SWAP = 3.55;
const POSES: Pose[] = [WALL, EPISODE, CLOSE, CLOSE, STAGE, STAGE];

function poseAt(act: number): Pose {
  const i = Math.min(POSES.length - 2, Math.floor(act));
  const [a, b] = [POSES[i]!, POSES[i + 1]!];
  const t = i === 1 ? smooth(0.1, 0.75, act - i) : smooth(0, 1, act - i);
  return {
    horizon: lerp(a.horizon, b.horizon, t),
    eye: lerp(a.eye, b.eye, t),
    push: lerp(a.push, b.push, t),
    wave: lerp(a.wave, b.wave, t),
    bright: lerp(a.bright, b.bright, t),
  };
}

/** Presses a line down to fit under words or a clip, keeping loud lines taller than quiet ones. */
function settle(up: number, room: number, loud: number): number {
  const free = room * 0.35;
  if (up <= free) return up;
  return free + (room - free) * Math.min(1, 0.15 + loud * 0.85) * (1 - Math.exp(-(up - free) / (room - free + 1)));
}

export class Scene {
  private lines: Line[] = [];
  private level = new Float32Array();
  private peak = new Float32Array();
  private pull = new Float32Array();
  private drawn = new Float32Array();
  private speed = new Float32Array();
  private room = new Float32Array();
  /** How far the playhead has turned from ice to yellow. */
  private hot = 0;
  /** Where the in and out brackets stand, in seconds. They glide when someone moves them. */
  private edges = [MOMENT.from, MOMENT.to] as [number, number];
  private middle = 0.5;
  private push = 0;
  private last: { x: number; y: number } | null = null;
  private width = 0;
  private spacing = 9;

  private fit(width: number) {
    if (width === this.width) return;
    this.width = width;
    const count = Math.round(clamp((width / lerp(6.6, 8.6, clamp((width - 390) / 800))) * 1.4, 70, 300));
    this.spacing = (width * 1.4) / count;
    this.lines = buildLines(count);
    const total = this.lines.length;
    this.level = new Float32Array(total).fill(0.5);
    this.peak = new Float32Array(total);
    this.pull = new Float32Array(total);
    this.drawn = new Float32Array(total);
    this.speed = new Float32Array(total);
    this.room = new Float32Array(total).fill(-1);
  }

  /** The moment of the episode standing at a place on the screen. */
  timeAt = (x: number) => (this.middle + ((x / this.width - 0.5) * (FOCUS - this.push)) / FOCUS) * SECONDS;

  /** `dt` of 0 settles everything at once, for a still picture. */
  step(stage: Stage, time: number, dt: number): Frame {
    const { width: w, height: h, act, pointer, cut, frame, strip } = stage;
    this.fit(w);
    const still = dt === 0;
    const end = act < SWAP ? 0 : 1;
    const pose = poseAt(end ? 5 : Math.min(act, 3));
    const narrow = clamp((900 - w) / 500);
    const focal = h * lerp(1, 0.86, narrow);
    const horizon = pose.horizon * h;
    const grown = end ? smooth(SWAP, 4.5, act) : 1;
    const resting = smooth(2.15, 2.55, act) * (1 - end);
    const wall = 1 - resting;
    const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-dt * rate));

    const middle = lerp(0.5, (MOMENT.from + MOMENT.to) / 2 / SECONDS, smooth(1.1, 1.75, act) * (1 - end));
    this.middle = middle;
    this.push = pose.push;
    const place = (u: number, depth: number) => w / 2 + ((u - middle) * w * depth) / (depth - pose.push);
    const xAt = (t: number) => place(t / SECONDS, FOCUS);

    const lit = end ? smooth(3.85, 4.2, act) : 1 - smooth(3.2, SWAP, act);
    const playheadU = end ? 0.5 : stage.playhead / SECONDS;
    const inCut = (l: Line) => !l.echo && l.u * SECONDS >= cut.from && l.u * SECONDS <= cut.to;
    const worth = !!end || (stage.playhead >= cut.from && stage.playhead <= cut.to);
    this.hot += ((worth ? 1 : 0) - this.hot) * ease(9);

    const cutLines = this.lines.filter(inCut);
    const marking = Math.max(smooth(0, 0.18, cut.lift), smooth(1.25, 1.65, act)) * (1 - end);
    const rise = smooth(0.14, 0.6, cut.lift);
    const open = cut.closing ? 1 : opened(cut.lift);
    const wipe = lerp(frame.left - 12, frame.right + 12, open);

    const base = horizon + (pose.eye * focal) / (FOCUS - pose.push);
    const middleOf = (strip.top + strip.bottom) / 2;
    const [flat, tall] = [lerp(base, middleOf, resting), (strip.bottom - strip.top) / 2];
    const through = clamp((stage.playhead - cut.from) / (cut.to - cut.from));
    const lightX = lerp(lerp(place(playheadU, FOCUS), wipe, rise), lerp(strip.left, strip.right, through), resting);
    const free = clearOf(stage.words, lightX, flat);
    const label = stage.scrubbing ? 14 : 0;
    const high = lerp(lerp(h * lerp(lerp(0.64, 0.26, pose.wave), 0.7, end) * grown, base - frame.top, rise), tall, resting);
    const lightUp = Math.min(high * (0.96 + 0.04 * loudness(stage.heard)), Math.max(0, free.up - label));
    const words = stage.scrubbing ? [...stage.words, { left: lightX - 24, right: lightX + 24, top: flat - lightUp - 34, bottom: flat - lightUp - 14 }] : stage.words;
    const gap = lerp((this.spacing * FOCUS) / (FOCUS - pose.push), (strip.right - strip.left) / cutLines.length, resting);

    const swipe = pointer && { from: this.last ?? pointer, to: pointer };
    this.last = pointer;

    const beams = this.lines.map((l, i): Beam => {
      const depth = l.depth - pose.push;
      const taken = inCut(l);
      const slot = taken ? (cutLines.indexOf(l) + 0.5) / cutLines.length : 0;
      const home = place(l.u, l.depth);
      const floor = horizon + (pose.eye * focal) / depth;
      // A cut moves as one group, in step.
      const x = taken ? lerp(lerp(home, lerp(frame.left, frame.right, slot), rise), lerp(strip.left, strip.right, slot), resting) : home;
      const base = taken ? lerp(lerp(floor, frame.bottom, rise), middleOf, resting) : floor;

      const heard = loudness(stage.heard - Math.abs(l.u - playheadU) * 1.5);
      this.level[i]! += (heard - this.level[i]!) * ease(heard > this.level[i]! ? 16 : 3);
      const level = this.level[i]!;
      this.peak[i] = still ? Math.min(1, level + 0.25) : Math.max(level, this.peak[i]! - dt * 0.35);

      const across = x / w;
      const hush = lerp(0.5 + 0.5 * smooth(0.1, 0.6, across + narrow * 0.35), 0.95 + 0.45 * Math.exp(-(((across - 0.5) / 0.34) ** 2)), end);
      const standing = (v: number) => ((0.12 + 10.4 * l.loud * hush * (0.68 + 0.32 * v)) * focal) / depth;
      const talking = (v: number) => h * 0.23 * Math.min(1, 0.02 + l.loud * (0.7 + 0.3 * v));
      const reach = (v: number) => lerp(standing(v), talking(v), pose.wave) * grown;
      let up = reach(level);
      let trail = Math.max(0, reach(this.peak[i]!) - up);

      this.pull[i]! *= Math.exp(-dt * 1.3);
      if (swipe && !still && !l.echo) {
        const off = Math.max(Math.min(swipe.from.x, swipe.to.x) - x, x - Math.max(swipe.from.x, swipe.to.x), 0);
        this.pull[i] = Math.max(this.pull[i]!, Math.exp(-((off / 52) ** 2)) * Math.max(0, base - swipe.to.y) * (0.45 + 0.55 * l.loud));
      }
      this.speed[i]! += ((this.pull[i]! - this.drawn[i]!) * 130 - this.speed[i]! * 11) * dt;
      this.drawn[i] = Math.max(0, this.drawn[i]! + this.speed[i]! * dt);
      const drawn = this.drawn[i]! * wall;
      if (drawn > up) {
        trail = Math.max(0, trail - (drawn - up));
        up = drawn;
      }

      if (taken) {
        const height = (frame.bottom - frame.top) * clamp(0.2 + 0.7 * l.loud);
        up = lerp(lerp(up, height, rise), tall * Math.min(1, 0.04 + l.loud * (0.66 + 0.3 * level)), resting);
        trail *= (1 - rise) * wall;
      }

      const free = clearOf(words, x, base);
      const allowed = Math.min(free.up, h * 2);
      const held = this.room[i]!;
      this.room[i] = held < 0 || allowed < held ? allowed : held + (allowed - held) * ease(4);
      up = settle(up, this.room[i]!, l.loud);
      trail = Math.min(trail, this.room[i]! - up);
      let down = Math.min(up + trail * 0.5, free.down, act < 1 ? lerp(Math.min(up, Math.max(0, stage.floor - base)), up, smooth(0.3, 1, act)) : up);

      if (taken) down *= 1 - rise;

      const played = l.u <= playheadU ? 1.1 : 0.62;
      const distance = l.echo ? smooth(0.02, 0.12, l.loud) * clamp(1 - (l.depth - FOCUS) / 26, 0.25, 0.7) * lerp(0.6, 0.3, pose.wave) : 1;
      const spoken = 0.62 + 0.7 * level + 0.5 * clamp(drawn / (h * 0.4));
      let glow = pose.bright * distance * spoken * lerp(played, 1, Math.max(end, taken ? marking * wall : 0));
      if (taken) glow = lerp(glow * (1 + marking * 0.2), 0.7, rise);
      else {
        glow *= wall * (1 - marking * lerp(0.4, 0.8, pose.wave));
        if (x > frame.left - 8 && x < frame.right + 8) glow *= 1 - rise;
      }
      // The playhead opens the clip as it crosses it, and the lines it passes are gone.
      if (rise > 0 && x > frame.left - 8 && x < frame.right + 8) glow *= cut.closing ? 1 - smooth(0, 0.6, cut.lift) : smooth(-4, 4, x - wipe);
      // The lines make room for the playhead, so it's always one thin line.
      glow *= smooth(0.3, 0.95, Math.abs(x - lightX) / gap) * lit;

      return {
        x,
        base,
        up,
        trail,
        down,
        width: l.echo ? 0.8 : 1.5,
        soft: l.echo ? clamp((l.depth - 16) / 16) * 1.4 : 0,
        glow,
        warm: 0,
        seed: l.seed,
      };
    });

    if (lit > 0)
      beams.push({
        x: lightX,
        base: flat,
        up: lightUp,
        trail: 0,
        down: act < 1 ? Math.min(lightUp, Math.max(0, stage.floor - flat)) : Math.min(lightUp, free.down),
        width: 1.7,
        soft: 0,
        glow: 1.9 * lit,
        warm: this.hot,
        seed: 0.5,
      });

    this.edges[0] += (cut.from - this.edges[0]) * ease(16);
    this.edges[1] += (cut.to - this.edges[1]) * ease(16);
    const [left, right] = [lerp(xAt(this.edges[0]), strip.left, resting) - 5, lerp(xAt(this.edges[1]), strip.right, resting) + 5];
    const brackets = marking * wall * (1 - rise);
    if (brackets > 0)
      for (const [edge, side] of [
        [left, -1],
        [right, 1],
      ] as const) {
        const at = edge + side * (1 - marking) * w * 0.05;
        const free = clearOf(words, at, flat);
        beams.push({
          x: at,
          base: flat,
          up: Math.min(h * lerp(0.7, 0.26, pose.wave), free.up),
          trail: 0,
          down: pose.wave * Math.min(h * 0.26, free.down),
          width: 1.4,
          soft: 0,
          glow: 1.1 * brackets,
          warm: 0,
          seed: -1,
        });
      }

    const size = narrow > 0.5 ? Math.min(w * 0.94, h * 0.52) : Math.min(w * 0.37, h * 0.55);
    const crowdWidth = Math.max(w, h * 1.15) * 1.4;
    return {
      width: w,
      height: h,
      time,
      horizon: flat,
      reflect: lerp(0.6, 0.85, pose.wave),
      spacing: gap,
      beams,
      person: {
        x: w * lerp(0.385, 0.5, narrow),
        y: base + h * 0.04 + (size * (1 - RECORDING.feet) * RECORDING.height) / RECORDING.width,
        width: size,
        alpha: 1 - smooth(0.05, 0.25, act),
        light: 1 - 0.12 * rise,
        // On a phone the clip needs the space they sit in.
        there: 1 - narrow * rise,
      },
      floor: stage.floor,
      crowd: {
        y: h * lerp(1.2, lerp(0.63, 0.7, narrow), smooth(3.5, 4.8, act)) + (crowdWidth * CROWD.height) / CROWD.width,
        width: crowdWidth,
        alpha: smooth(3.5, 3.9, act),
      },
      playhead: { x: lightX, top: flat - lightUp },
      cut: { left, right },
    };
  }
}

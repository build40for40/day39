import { cuts, DURATION, faceOf, FIRST, found, level, phrases, pose, RATE, whole } from "./episode.ts";
import { FRAGMENT, HEAD, RAISED, REACH, SHAPE, SHOT, VERTEX } from "./shaders.ts";
import { sweep } from "./speech.ts";

const COLS = 96;
const ROWS = 24;
const LAST = phrases.length - 1;
/** On arrival the light rests on the line before, then moves to the chosen one. */
const ARRIVAL = { rest: 0.9, land: 1.9 };
const POSES = 4;
/** How long a window rests on one moment before it can move, takes to shut and to open on the next, and how near that has to be first. */
const WINDOW = { rest: 0.26, shut: 0.05, open: 0.1, near: 240 };

export interface CurtainFrame {
  /** The playhead, in seconds. */
  time: number;
  phrase: number;
  scene: number;
  /** The middle of the moment in focus, which its waveform and controls keep under. */
  middle: number;
}

export interface Curtain {
  drawn: boolean;
  resize(): void;
  point(x: number): void;
  release(): void;
  play(on: boolean): void;
  /** Whether this point is on the focused moment. */
  hits(x: number): boolean;
  goTo(index: number): void;
  step(by: number): void;
  /** Lights one of the moments found in the whole episode. */
  mark(index: number): void;
  scroll(scene: number): void;
  destroy(): void;
}

interface Options {
  still: boolean;
  /** A sheet of 4:5 shots: a row for each speaker, a column for each pose. */
  shots: string;
  /** Where the page leaves room for the curtain, the waveform under it and the whole episode, and where the clip and its parts sit. */
  slot: () => Record<"strip" | "wave" | "map" | "clip" | "picture" | "progress", DOMRect>;
  onFrame: (frame: CurtainFrame) => void;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const nearestFound = (index: number) =>
  found.reduce((best, f, i) => (Math.abs(f.phrase - index) < Math.abs(found[best]!.phrase - index) ? i : best), 0);

function program(gl: WebGL2RenderingContext) {
  const p = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

function speechTexture(size: number) {
  const data = new Uint8Array(size * 2);
  for (let i = 0; i < size; i++) {
    const x = (i / size) * DURATION * RATE;
    const k = Math.floor(x);
    data[i * 2] = 255 * mix(level[k] ?? 0, level[k + 1] ?? 0, x - k);
    data[i * 2 + 1] = 255 * (level[k] ?? 0) * Math.abs(Math.sin(i * 12.9898) * Math.cos(i * 4.1414));
  }
  return data;
}

export function createCurtain(canvas: HTMLCanvasElement, { still, shots, slot, onFrame }: Options): Curtain {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  const prog = gl && program(gl);
  const at = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!at.has(name)) at.set(name, gl!.getUniformLocation(prog!, name));
    return at.get(name)!;
  };

  const cloth = new Float32Array(COLS * ROWS);
  const pos = new Float32Array(COLS);
  const vel = new Float32Array(COLS);
  const focus = new Float32Array(phrases.length);
  const poses = phrases.map(() => 1);

  let vw = 1;
  let vh = 1;
  let quality = 1;
  let scene = 0;
  let target = FIRST / LAST;
  let sweepAt = still ? target : (FIRST - 1) / LAST;
  let arriving = !still;
  let picked = found.findIndex((f) => f.phrase === FIRST);
  let wholeAt = mix(found[picked]!.from, found[picked]!.to, 0.4);
  let speed = 0;
  let current = still ? FIRST : FIRST - 1;
  let aperture = 1;
  let since = 0;
  let play = phrases[current]!.start;
  let playing = true;
  let held = 0;
  let pointer = 0;
  let stir = 0;
  let turn = -1;
  let pulse = 0;
  let power = still ? 1 : 0.5;
  const chosen = found.map((_, i) => Number(i === picked));
  let clock = 0;
  let last = 0;
  let raf = 0;
  let slow = 0;
  let rowClock = 0;
  let shown = 0;
  let ready = false;
  let voice = 0;
  let landed = Infinity;
  let middle: number | undefined;

  if (gl && prog) {
    gl.useProgram(prog);
    const texture = (unit: number, name: string, filter: number) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
      gl.uniform1i(u(name), unit);
    };
    texture(0, "uSpeech", gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 4096, 1, 0, gl.RG, gl.UNSIGNED_BYTE, speechTexture(4096));
    gl.generateMipmap(gl.TEXTURE_2D);
    texture(1, "uCloth", gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    texture(2, "uEpisode", gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, whole.length, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(whole.map((h) => h * 255)));
    gl.uniform1fv(u("uCuts"), cuts);

    const drawnOut = [1, 1 / 9, 1 / 34, 1 / 150];
    const names = ["uSharp", "uSoft", "uSofter", "uSmeared"];
    const layers = drawnOut.map((_, i) => {
      const array = gl.createTexture();
      gl.activeTexture(gl.TEXTURE3 + i);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, i ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      if (!i) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      gl.uniform1i(u(names[i]!), 3 + i);
      return array;
    });

    const img = new Image();
    img.src = shots;
    img.decode().then(
      () => {
        const size = img.naturalWidth / POSES;
        const tall = img.naturalHeight / 2;
        const count = POSES * 2;
        const cell = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        const thin = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
        cell.canvas.width = thin.canvas.width = size;
        cell.canvas.height = tall;
        const heights = drawnOut.map((k) => Math.max(4, Math.round(tall * k)));
        heights.forEach((h, i) => {
          gl.activeTexture(gl.TEXTURE3 + i);
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, layers[i]!);
          gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, size, h, count, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        });
        for (let n = 0; n < count; n++) {
          cell.drawImage(img, -(n % POSES) * size, -Math.floor(n / POSES) * tall);
          heights.forEach((h, i) => {
            thin.canvas.height = h;
            thin.imageSmoothingQuality = "high";
            thin.drawImage(cell.canvas, 0, 0, size, h);
            gl.activeTexture(gl.TEXTURE3 + i);
            gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, n, size, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, thin.canvas);
          });
        }
        gl.activeTexture(gl.TEXTURE3);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        ready = true;
        if (still) draw();
      },
      () => {},
    );
  }

  const narrow = () => vw < 700;
  const scale = () => (narrow() ? (vw * 0.64) / 3.6 : 118);
  const edge = () => (narrow() ? vw * 0.44 : Math.min(330, vw * 0.24));
  const HOME = FIRST / LAST;
  const lensOf = (s: number) => (s < HOME ? mix(edge(), vw / 2, s / HOME) : mix(vw / 2, vw - edge(), (s - HOME) / (1 - HOME)));
  const under = (x: number) => {
    const from = narrow() ? vw * 0.08 : edge();
    const s = (x - vw / 2) / (vw / 2 - from);
    return clamp(HOME + s * (s < 0 ? HOME : 1 - HOME));
  };

  const middleOf = (index: number) => {
    const p = phrases[index]!;
    return ((p.start + p.end) / 2 - sweep(phrases, sweepAt)) * scale() + lensOf(sweepAt);
  };

  function resize() {
    vw = innerWidth;
    vh = canvas.clientHeight || innerHeight;
    const dpr = Math.min(devicePixelRatio || 1, narrow() ? 2 : 1.5) * quality;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    middle = undefined;
    if (gl && prog) {
      const count = Math.floor(vw / (narrow() ? 5 : 7));
      const peak = (from: number, to: number) => {
        let top = 0;
        for (let i = Math.floor(from * count) + 1; i < Math.floor(to * count) - 1; i++) top = Math.max(top, whole[Math.floor((i / count) * 255)]!);
        return top;
      };
      gl.uniform3fv(u("uFound"), found.flatMap((f) => [f.from, f.to, peak(f.from, f.to)]));
    }
    if (still) draw();
  }

  function layout() {
    const { strip, wave, map, clip, picture, progress } = slot();
    const [a, b] = [Math.min(1, scene), Math.max(0, scene - 1)];
    const hero = [strip.top, wave.top] as const;
    const end = [map.top, map.bottom] as const;
    return {
      hero,
      end,
      wave,
      clip,
      picture,
      progress,
      beam: mix(mix(hero[0], vh * 0.08, ease(0, 0.8, a)), end[0], ease(0, 0.5, b)),
      hem: mix(hero[1], vh * 1.02, ease(0.15, 0.85, a)),
      open: ease(0, 0.5, a),
      lift: ease(0.02, 0.76, a),
      settle: ease(0.06, 0.5, b),
      spread: ease(0.36, 0.94, b),
      whole: ease(0.4, 0.86, b),
    };
  }

  function simulate(dt: number, lens: number) {
    const steps = 3;
    const h = dt / steps;
    for (let n = 0; n < steps; n++) {
      for (let i = 0; i < COLS; i++) {
        const left = pos[Math.max(0, i - 1)]!;
        const right = pos[Math.min(COLS - 1, i + 1)]!;
        const x = (i / (COLS - 1)) * vw;
        const near = Math.exp(-((x - lens) ** 2) / (2 * 120 ** 2));
        const touch = Math.exp(-((x - pointer) ** 2) / (2 * 90 ** 2)) * stir;
        const draught = 26 * Math.sin(clock * 0.9 + i * 0.16) * Math.sin(clock * 0.37 - i * 0.05);
        const pull = near * speed * 5 + touch * 7 + draught - pos[i]! * 9 - vel[i]! * 1.9 + (left + right - 2 * pos[i]!) * 420;
        vel[i] = vel[i]! + pull * h;
      }
      for (let i = 0; i < COLS; i++) pos[i] = clamp(pos[i]! + vel[i]! * h, -90, 90);
    }
  }

  function advance(dt: number) {
    clock += dt;
    power = Math.min(1, power + dt / 0.7);
    if (ready) shown = Math.min(1, shown + dt / 0.35);

    const before = lensOf(sweepAt);
    if (arriving) {
      sweepAt = mix((FIRST - 1) / LAST, HOME, ease(ARRIVAL.rest, ARRIVAL.land, clock));
      arriving = clock < ARRIVAL.land;
    } else sweepAt += (target - sweepAt) * Math.min(1, 6 * dt);
    speed = mix(speed, (lensOf(sweepAt) - before) / dt, 0.35);
    stir *= Math.exp(-dt * 7);

    const aimed = arriving ? (clock < ARRIVAL.rest + 0.25 ? FIRST - 1 : FIRST) : Math.round(target * LAST);
    since += dt;
    const moving = aimed !== current && since > WINDOW.rest;
    if (moving) aperture = Math.max(0, aperture - dt / WINDOW.shut);
    else if (Math.abs(middleOf(current) - lensOf(sweepAt)) < WINDOW.near) aperture = Math.min(1, aperture + dt / WINDOW.open);
    if (moving && !aperture) {
      since = 0;
      current = aimed;
      play = Math.max(play, phrases[aimed]!.start);
      if (play > phrases[aimed]!.end) play = phrases[aimed]!.start;
      picked = nearestFound(aimed);
    }
    // It keeps under the face, and near the pointer when that's moving too fast for a face to open.
    const lens = lensOf(sweepAt);
    const below = clamp(middleOf(current), lens - 180, lens + 180);
    middle = mix(middle ?? below, below, 1 - Math.exp(-dt * 24));
    chosen.forEach((v, i) => (chosen[i] = v + (Number(i === picked) - v) * Math.min(1, dt * 9)));

    const now = phrases[current]!;
    held -= dt;
    if (held <= 0 && playing) {
      play += dt;
      if (play > now.end + 0.7) play = now.start;
    }

    const wanted = pose(now, play);
    if (turn < 0 && wanted !== poses[current]) turn = 0;
    if (turn >= 0) {
      turn += dt;
      if (turn > 0.07) poses[current] = wanted;
      if (turn > 0.24) turn = -1;
    }
    voice = mix(voice, level[Math.floor(play * RATE)] ?? 0, Math.min(1, dt * 5));
    landed = scene < 0.7 ? Infinity : landed === Infinity ? 0 : landed + dt;
    const moment = found[picked]!;
    const along = clamp((play - now.start) / (now.end - now.start));
    wholeAt += (mix(moment.from, moment.to, 0.08 + 0.8 * along) - wholeAt) * Math.min(1, 9 * dt);
    pulse = turn < 0 ? 0 : 0.14 * (turn < 0.07 ? turn / 0.07 : 1 - (turn - 0.07) / 0.17);

    simulate(dt, lensOf(sweepAt));
    rowClock += dt;
    if (rowClock > 0.022) {
      rowClock = 0;
      cloth.copyWithin(COLS, 0, COLS * (ROWS - 1));
    }
    cloth.set(pos);
  }

  function draw() {
    const now = phrases[current]!;
    const at = still ? mix(now.start, now.end, 0.62) : clamp(play, now.start, now.end);
    const centre = still ? middleOf(current) : (middle ?? middleOf(current));
    onFrame({ time: at, phrase: current, scene, middle: centre });

    if (gl && prog) {
      if (still) {
        shown = ready ? 1 : 0;
        chosen.forEach((_, i) => (chosen[i] = Number(i === picked)));
        poses[current] = 0;
        wholeAt = mix(found[picked]!.from, found[picked]!.to, 0.4);
      }
      const l = layout();
      const n = narrow();
      const pps = scale();
      const offset = sweep(phrases, sweepAt) * pps - lensOf(sweepAt);
      const middle = middleOf(current);
      focus.fill(0)[current] = still ? 1 : aperture && mix(0.45, 1, ease(0, 1, aperture));
      const { lift, settle, spread, wave, clip, picture, progress } = l;
      const margin = mix(n ? -30 : vw * 0.045, -vw * 0.12, settle);
      const height = l.hero[1] - l.hero[0];
      const tall = height * SHOT;
      const wide = tall * SHAPE;
      const pitch = n ? 5 : 7;
      const long = Math.floor(wave.width / pitch) * pitch;
      const half = Math.min(height * 0.5, vw * 0.46);
      const bloom = still ? 1.3 : 0.85 + 0.6 * voice + (landed < 0.3 ? ease(0, 0.3, landed) : Math.exp((0.3 - landed) / 0.7)) * 1.5;
      const across = (from: number, to: number, end: number) => mix(mix(from, to, lift), end, spread);
      const down = (from: number, to: number, end: number) => mix(mix(from, to, lift), end, settle);
      const endMiddle = (l.end[0] + l.end[1]) / 2;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, COLS, ROWS, 0, gl.RED, gl.FLOAT, cloth);
      gl.uniform2f(u("uView"), vw, vh);
      gl.uniform1f(u("uPixel"), canvas.width / vw);
      gl.uniform1f(u("uTime"), still ? 4 : clock);
      gl.uniform1f(u("uPower"), power);
      gl.uniform1f(u("uShown"), shown);
      gl.uniform1f(u("uPulse"), pulse);
      gl.uniform4fv(u("uTakes"), phrases.flatMap((p, i) => [p.start, p.end, p.speaker, p.speaker * POSES + poses[i]!]));
      gl.uniform1fv(u("uFocus"), focus);
      gl.uniform2f(u("uFrame"), l.beam, l.hem);
      gl.uniform2f(u("uHero"), ...l.hero);
      gl.uniform2f(u("uEnd"), ...l.end);
      gl.uniform4f(u("uGap"), middle - half, middle + half, mix(middle - half, margin, l.open), mix(middle + half, vw - margin, l.open));
      gl.uniform1f(u("uOpen"), l.open);
      gl.uniform3f(u("uStrip"), pps, offset, DURATION);
      gl.uniform1f(u("uPitch"), pitch);
      gl.uniform4f(u("uWhole"), l.whole, wholeAt, pitch, mix(found[picked]!.peak * REACH, REACH, 0.25) * RAISED);
      gl.uniform4f(u("uMoment"), now.start, now.end, current, faceOf(now.speaker));
      gl.uniform1f(u("uHug"), wave.height * 0.45);
      gl.uniform1f(u("uBloom"), bloom);
      gl.uniform1fv(u("uChosen"), chosen);
      gl.uniform1f(u("uPlay"), at);
      gl.uniform1f(u("uLift"), lift);
      gl.uniform1f(u("uSpread"), spread);
      gl.uniform4f(
        u("uClip"),
        across(middle, clip.x + clip.width / 2, vw / 2),
        down((l.hero[0] + l.hero[1]) / 2, clip.y + clip.height / 2, endMiddle),
        across(half * 2, clip.width, vw + 4),
        down(height, clip.height, l.end[1] - l.end[0]),
      );
      gl.uniform4f(
        u("uPicture"),
        across(middle + (0.5 - faceOf(now.speaker)) * wide, picture.x + picture.width / 2, vw / 2),
        down(l.hero[0] + (0.5 - HEAD) * tall, picture.y + picture.height / 2, endMiddle),
        across(wide, picture.width, vw + 4),
        across(tall, picture.height, (vw + 4) / SHAPE),
      );
      gl.uniform4f(
        u("uWave"),
        across(wave.x + wave.width / 2, progress.x + progress.width / 2, vw / 2),
        down((wave.top + wave.bottom) / 2, progress.y + progress.height / 2, endMiddle + (l.end[1] - l.end[0]) * 0.4),
        across(long, progress.width, vw),
        mix(wave.height * 0.33, 1.5, lift),
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  function frame(ms: number) {
    raf = requestAnimationFrame(frame);
    const gap = (ms - last) / 1000;
    last = ms;
    advance(clamp(gap, 0.001, 0.04));
    draw();
    slow = clock > 2 && gap > 0.024 && gap < 0.2 ? slow + 1 : Math.max(0, slow - 0.25);
    if (slow > 40 && quality > 0.55) {
      quality *= 0.8;
      slow = 0;
      resize();
    }
  }

  function wake() {
    cancelAnimationFrame(raf);
    if (still || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function aim(s: number) {
    target = clamp(s);
    arriving = false;
    if (!still) return;
    sweepAt = target;
    current = Math.round(target * LAST);
    picked = nearestFound(current);
    play = phrases[current]!.start;
    draw();
  }

  document.addEventListener("visibilitychange", wake);
  resize();
  wake();

  return {
    drawn: Boolean(prog),
    resize,
    point(x) {
      stir = clamp((x - pointer) * 60, -1400, 1400);
      pointer = x;
      const s = under(x) * LAST;
      const index = Math.round(s);
      if (still) return aim(index / LAST);
      const lean = s - index;
      const p = phrases[index]!;
      play = mix(p.start, p.end, clamp(lean + 0.5));
      held = 0.35;
      aim((index + lean * 0.35) / LAST);
    },
    hits: (x) => Math.abs(x - middleOf(current)) < (narrow() ? vw * 0.3 : 170),
    release: () => aim(Math.round(target * LAST) / LAST),
    play: (on) => (playing = on),
    goTo: (index) => aim(index / LAST),
    mark(index) {
      picked = index;
      if (still) draw();
    },
    step: (by) => aim((Math.round(target * LAST) + by) / LAST),
    scroll(value) {
      scene = still ? Math.round(value) : value;
      if (still) draw();
    },
    destroy() {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", wake);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

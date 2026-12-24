<script setup lang="ts">
// One continuous scene behind the page: the sample episode as a wall of light. The slot marks itself up for it: `data-act` for
// each stop on the way down (the act it reaches at the top of the screen and, if it's pinned, the act it leaves on),
// `data-clear` for words the light stays away from (`wide` keeps it down across the room), `data-floor` for the strip the hero's reflections stop above, `data-cut`
// for the frame of the hero's clip and `data-strip` for where it rests beside what it became.
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { MOMENT, SECONDS, type Stretch } from "./episode.ts";
import { Flat } from "./flat.ts";
import { Light } from "./light.ts";
import { CROWD, load, RECORDING } from "./photos.ts";
import { clamp, lerp, smooth, type Box, type Words } from "./room.ts";
import { Scene } from "./scene.ts";
import { REST, resting, Scrub } from "./scrub.ts";

export interface Now {
  act: number;
  /** Seconds into the episode. */
  time: number;
  heard: number;
  /** How far out of the wall the moment is in the hero, then further down. */
  lift: number;
  foundLift: number;
  /** The top of the yellow line, in pixels. */
  playhead: { x: number; top: number };
  cutX: number;
  /** Where the in and out brackets stand. */
  edges: [number, number];
  /** The hero's clip is on its way out. */
  closing: boolean;
  /** How many clips the hero has cut. */
  cuts: number;
  /** Someone is moving the playhead, or just was. */
  scrubbing: boolean;
  /** Nothing moves by itself. */
  still: boolean;
}

const { moment, paused } = defineProps<{ moment: Stretch; paused: boolean }>();
const emit = defineEmits<{ now: [now: Now] }>();

const MAX_RATIO = 1.5;

const root = ref<HTMLElement>();
let canvas: HTMLCanvasElement;
let painter: Light | Flat | undefined;
const scene = new Scene();
const scrub = new Scrub();
let ratio = 1;
let time = 0;
let last = 0;
let frame = 0;
let slow = 0;
let visible = true;
let act = 0;
let looped = 0;
/** Where the playhead rests when nothing moves by itself. */
let rest: number | undefined;
let pointer: { x: number; y: number } | null = null;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const stop = new AbortController();
let watcher: IntersectionObserver | undefined;

const isStill = () => calm.matches || painter instanceof Flat;

function actNow(): number {
  const stops = [...root.value!.querySelectorAll<HTMLElement>("[data-act]")].flatMap((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    const [from, to] = el.dataset.act!.split(" ").map(Number);
    return to === undefined ? [{ y: top, act: from! }] : [{ y: top, act: from! }, { y: bottom - innerHeight, act: to }];
  });
  const next = stops.findIndex((s) => s.y > 0.5);
  if (next === 0) return stops[0]!.act;
  if (next < 0) return stops.at(-1)!.act;
  const [a, b] = [stops[next - 1]!, stops[next]!];
  return lerp(a.act, b.act, -a.y / (b.y - a.y));
}

function draw(dt: number) {
  const box = canvas.getBoundingClientRect();
  const local = (el: Element): Words => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top - box.top, bottom: r.bottom - box.top, wide: (el as HTMLElement).dataset.clear === "wide" };
  };
  const all = (name: string) => [...root.value!.querySelectorAll(`[data-${name}]`)].map(local);
  act = actNow();
  if (isStill()) act = act < 0.5 ? 0 : act < 2.15 ? 2 : act < 4.3 ? 3 : 5;

  scrub.paused = paused;
  if (dt) scrub.step(dt, act < 0.25);
  else scrub.settle(rest);
  const inHero = act < 0.6;
  const settled = act >= 1.5;
  if (!settled) looped = moment.from;
  else if (!dt || (paused && act > 2.15)) looped = resting(moment);
  else if (!paused) looped += dt;
  if (looped > moment.to + REST || looped < moment.from) looped = moment.from;

  const foundLift = smooth(2.3, 2.65, act) * (1 - smooth(4.75, 4.95, act));
  const own = scrub.lift > 0 ? Math.min(scrub.heard, MOMENT.to) : scrub.time;
  const playhead = settled ? Math.min(looped, moment.to) : lerp(own, moment.from, smooth(0.25, 1.4, act));
  const cut = inHero ? MOMENT : moment;

  const closing = !!dt && !scrub.cutting;
  const drawn = scene.step(
    {
      width: box.width,
      height: box.height,
      act,
      words: all("clear").filter((r) => r.bottom > -40 && r.top < box.height + 40),
      floor: all("floor")[0]!.top - 6 + Math.min(act, 1) * box.height,
      playhead,
      heard: playhead,
      cut: { from: cut.from, to: cut.to, lift: inHero ? scrub.lift : 0, closing },
      frame: all("cut")[0]!,
      strip: all("strip")[0]!,
      scrubbing: act < 0.12 && scrub.scrubbing && scrub.lift < 0.12,
      pointer: pointer && { x: pointer.x, y: pointer.y - box.top },
    },
    time,
    dt,
  );
  painter!.draw(drawn, ratio);
  const { left, right } = drawn.cut;
  emit("now", {
    act,
    time: playhead,
    heard: playhead,
    lift: scrub.lift,
    foundLift,
    playhead: drawn.playhead,
    cutX: (left + right) / 2,
    edges: [left, right],
    closing,
    cuts: scrub.cuts,
    scrubbing: scrub.scrubbing,
    still: isStill(),
  });
}

function tick(now: number) {
  frame = requestAnimationFrame(tick);
  const passed = now - last;
  last = now;
  const dt = Math.min(0.033, Math.max(0.001, passed / 1000));
  if (!paused) time += dt;
  slow = passed < 200 && passed > 24 ? slow + 1 : Math.max(0, slow - 1);
  if (slow > 40 && ratio > 1) {
    ratio = 1;
    slow = 0;
  }
  draw(dt);
}

function drawStill() {
  cancelAnimationFrame(frame);
  // The words the light clears can move once the first frame has told the page what's cut, so it's drawn twice.
  frame = requestAnimationFrame(() => {
    draw(0);
    frame = requestAnimationFrame(() => draw(0));
  });
}

function run() {
  cancelAnimationFrame(frame);
  if (!painter || !visible || document.hidden) return;
  if (isStill()) return drawStill();
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function start() {
  const token = (name: string) => getComputedStyle(root.value!).getPropertyValue(name).trim();
  const night = token("--night");
  const rgb = [1, 3, 5].map((i) => parseInt(night.slice(i, i + 2), 16) / 255) as [number, number, number];
  try {
    painter = new Light(canvas, rgb);
  } catch {
    const fresh = canvas.cloneNode() as HTMLCanvasElement;
    canvas.replaceWith(fresh);
    canvas = fresh;
    painter = new Flat(canvas, { night, ice: token("--ice"), light: token("--light") });
  }
}

function touch(e: PointerEvent) {
  if ((e.target as Element).closest?.("a, button, [data-handle]")) return void (pointer = null);
  pointer = { x: e.clientX, y: e.clientY };
  if (act < 0.25 && !isStill()) scrub.seek(scene.timeAt(e.clientX));
}

/** Moves the playhead, for the keyboard. */
function nudge(by: number) {
  if (!isStill()) return scrub.nudge(by);
  rest = clamp((rest ?? resting(MOMENT)) + by, 0, SECONDS - 0.05);
  drawStill();
}
defineExpose({ nudge, timeAt: scene.timeAt });

watch(
  () => moment,
  () => isStill() && drawStill(),
);

onMounted(() => {
  canvas = root.value!.querySelector("canvas")!;
  ratio = Math.min(MAX_RATIO, devicePixelRatio || 1);
  start();
  const show = (which: "person" | "crowd", photo: typeof CROWD) =>
    load(photo).then((image) => {
      if (stop.signal.aborted) return;
      painter!.show(which, image);
      still();
    });
  show("person", RECORDING).finally(() => show("crowd", CROWD));
  const on = { signal: stop.signal, passive: true };
  const still = () => isStill() && visible && drawStill();
  const leave = () => (pointer = null);
  addEventListener("pointermove", touch, on);
  addEventListener("pointerdown", touch, on);
  addEventListener("pointerup", (e) => e.pointerType !== "mouse" && leave(), on);
  addEventListener("pointercancel", leave, on);
  document.documentElement.addEventListener("pointerleave", leave, on);
  addEventListener("scroll", still, on);
  addEventListener("resize", still, on);
  document.addEventListener("visibilitychange", run, on);
  calm.addEventListener("change", run, on);
  document.fonts.ready.then(still);
  watcher = new IntersectionObserver(([e]) => {
    visible = e!.isIntersecting;
    run();
  });
  watcher.observe(root.value!);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  watcher?.disconnect();
  stop.abort();
  painter?.dispose();
});
</script>

<template>
  <div ref="root" class="room">
    <div class="behind" aria-hidden="true"><canvas /></div>
    <slot />
  </div>
</template>

<style scoped>
.room {
  position: relative;
}

.behind {
  position: absolute;
  inset: 0;
}

.behind :deep(canvas) {
  position: sticky;
  top: 0;
  display: block;
  width: 100%;
  height: 100vh;
  height: 100lvh;
}
</style>

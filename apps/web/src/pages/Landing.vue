<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import Logo from "../components/Logo.vue";
import Clip from "../components/landing/Clip.vue";
import { createCurtain, type Curtain, type CurtainFrame } from "../components/landing/curtain.ts";
import { FIRST, found, phrases, whole } from "../components/landing/episode.ts";
import small from "../components/landing/speakers-small.webp";
import large from "../components/landing/speakers.webp";
import { clock } from "../components/landing/speech.ts";
import { RAISED, REACH } from "../components/landing/shaders.ts";
import { go } from "../router.ts";

const studio = () => go("/studio");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const touch = matchMedia("(pointer: coarse)").matches;
const shots = innerWidth < 700 ? small : large;

const canvas = ref<HTMLCanvasElement>();
const page = ref<HTMLElement>();
const sound = ref<HTMLElement>();
const picked = ref(FIRST);
const time = ref(phrases[FIRST]!.start);
const active = ref(0);
const drawn = ref(true);
const playing = ref(!still);
const used = ref(false);
const keys = ref(false);

let curtain: Curtain | undefined;
let find = (_: string): HTMLElement => page.value!;

const between = (v: number, from: number, to: number) => Math.min(1, Math.max(0, (v - from) / (to - from)));

function onFrame({ time: at, phrase: index, scene, middle }: CurtainFrame) {
  sound.value?.style.setProperty("--middle", `${middle}px`);
  picked.value = index;
  time.value = at;
  active.value = scene < 0.46 ? 0 : scene < 1.34 ? 1 : 2;
  const seen: Record<string, boolean> = {
    sound: scene < 0.02,
    cue: scene < 0.02 && (!used.value || keys.value),
    find: active.value === 0,
    clip: active.value === 1,
    made: scene >= 0.76 && scene < 1.07,
    bring: active.value === 2,
  };
  for (const [name, v] of Object.entries(seen)) find(name).classList.toggle("unseen", !v);
}

const height = () => page.value!.querySelector<HTMLElement>(".pin")!.offsetHeight;

// Each stop holds still for a stretch of scrolling before it changes, so wherever scrolling ends there's one to read.
function onScroll() {
  const at = Math.min(2, scrollY / height());
  const from = Math.min(1, Math.floor(at));
  curtain?.scroll(from + between(at - from, 0.24, 0.78));
}
const onResize = () => {
  curtain?.resize();
  onScroll();
};

let ride = 0;
const halt = () => cancelAnimationFrame(ride);

function show(screen: number, focus?: string) {
  halt();
  const land = () => focus && page.value?.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  const from = scrollY;
  const to = screen * height();
  if (still) {
    scrollTo(0, to);
    return land();
  }
  const start = performance.now();
  const move = (ms: number) => {
    const t = Math.min(1, Math.max(0, (ms - start) / 1500));
    scrollTo(0, from + (to - from) * (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2));
    if (t < 1) ride = requestAnimationFrame(move);
    else land();
  };
  ride = requestAnimationFrame(move);
}

const cut = () => show(1, ".again");

function open(index: number) {
  curtain?.goTo(index);
  cut();
}
const reveal = (screen: number) => active.value !== screen && show(screen);

onMounted(() => {
  const parts = new Map([...page.value!.querySelectorAll<HTMLElement>("[data-part]")].map((el) => [el.dataset.part!, el]));
  find = (name) => parts.get(name)!;
  const pin = page.value!.querySelector(".pin")!;
  const places = ["strip", "wave", "map", "clip", "picture", "progress"] as const;
  const boxes = places.map((name) => [name, page.value!.querySelector(`.${name}`)!] as const);
  const slot = () => {
    const { top } = pin.getBoundingClientRect();
    const inPin = (el: Element) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return new DOMRect(x, y - top, width, height);
    };
    return Object.fromEntries(boxes.map(([name, el]) => [name, inPin(el)])) as Record<(typeof places)[number], DOMRect>;
  };
  curtain = createCurtain(canvas.value!, { still, shots, slot, onFrame });
  drawn.value = curtain.drawn;
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onResize);
  addEventListener("wheel", halt, { passive: true });
  addEventListener("touchstart", halt, { passive: true });
  onScroll();
});

onBeforeUnmount(() => {
  curtain?.destroy();
  removeEventListener("scroll", onScroll);
  removeEventListener("resize", onResize);
  removeEventListener("wheel", halt);
  removeEventListener("touchstart", halt);
  halt();
});

function toggle() {
  playing.value = !playing.value;
  curtain?.play(playing.value);
}

let pressed: { x: number; onMoment: boolean } | undefined;
function point(x: number) {
  used.value = true;
  curtain?.point(x);
}
function onDown(e: PointerEvent) {
  pressed = { x: e.clientX, onMoment: curtain?.hits(e.clientX) ?? false };
  if (!pressed.onMoment) point(e.clientX);
}
function onMove(e: PointerEvent) {
  // A mouse on its way down to the controls doesn't change the moment they belong to.
  const leaving = !pressed && e.movementY > Math.abs(e.movementX) / 2;
  if (e.pointerType === "mouse" ? !leaving : pressed && Math.abs(e.clientX - pressed.x) > 6) point(e.clientX);
}
function onUp(e: PointerEvent) {
  curtain?.release();
  if (pressed?.onMoment && Math.abs(e.clientX - pressed.x) < 6) cut();
  pressed = undefined;
}

function onKey(e: KeyboardEvent) {
  const steps: Record<string, () => void> = {
    ArrowLeft: () => curtain?.step(-1),
    ArrowDown: () => curtain?.step(-1),
    ArrowRight: () => curtain?.step(1),
    ArrowUp: () => curtain?.step(1),
    Home: () => curtain?.goTo(0),
    End: () => curtain?.goTo(phrases.length - 1),
    Enter: cut,
    " ": toggle,
  };
  if (!steps[e.key]) return;
  e.preventDefault();
  steps[e.key]!();
}
</script>

<template>
  <div ref="page" class="landing soundbite">
    <main class="track">
      <div class="pin">
        <canvas v-show="drawn" ref="canvas" class="curtain" aria-hidden="true" />
        <div v-if="!drawn && active === 0" class="curtain plain" aria-hidden="true">
          <i v-for="n in 3" :key="n" :style="{ backgroundImage: `url(${shots})` }" />
        </div>

        <header class="bar">
          <a class="mark" href="/day39/" @click.prevent="go('/')"><Logo /> Soundbite</a>
          <button class="nav" @click="studio">Open the studio</button>
        </header>

        <section :class="{ away: active !== 0 }" @focusin="reveal(0)">
          <div class="strip">
            <div
              class="scrub"
              role="slider"
              tabindex="0"
              aria-label="Scrub the sample episode. Arrow keys move, Enter cuts the clip."
              aria-valuemin="1"
              :aria-valuemax="phrases.length"
              :aria-valuenow="picked + 1"
              :aria-valuetext="clock(phrases[picked]!.start)"
              @pointermove="onMove"
              @pointerdown="onDown"
              @pointerup="onUp"
              @pointercancel="pressed = undefined"
              @pointerleave="curtain?.release()"
              @keydown="onKey"
              @focus="keys = ($event.target as HTMLElement).matches(':focus-visible')"
              @blur="keys = false"
            />
            <div v-show="drawn" ref="sound" class="sound" data-part="sound">
              <button v-if="!still" class="toggle" :aria-label="playing ? 'Pause the silent sample' : 'Play the silent sample'" @click="toggle">
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path :d="playing ? 'M4.5 3v10M11.5 3v10' : 'M4.5 2.8 12.5 8l-8 5.2z'" /></svg>
              </button>
              <span class="wave" />
              <span class="at">{{ clock(time) }}</span>
              <button class="second" @click="cut">Cut this clip</button>
            </div>
          </div>
          <span v-show="drawn" class="cue" data-part="cue">{{ keys ? "Arrow keys move, Enter cuts" : "Drag through a sample episode" }}</span>
          <div class="floor">
            <div class="find" data-part="find">
              <h1>Turn your podcast into&nbsp;clips.</h1>
              <p>Upload an episode. Soundbite finds the best moments and makes clips and quote cards, ready to&nbsp;post.</p>
              <button class="primary" @click="studio">Upload an episode</button>
              <small>Up to 2 GB. 5 uploads every 30&nbsp;days.</small>
            </div>
          </div>
        </section>

        <section :class="{ away: active !== 1 }" @focusin="reveal(1)">
          <div class="stage">
            <div class="words unseen" data-part="clip">
              <h2>That moment is now a&nbsp;clip.</h2>
              <div class="choices">
                <button class="primary" @click="studio">Upload an episode</button>
                <button class="again" @click="show(0, '.scrub')">Pick another moment</button>
              </div>
            </div>
            <Clip class="unseen" data-part="made" :picked="picked" :time="time" :shots="drawn ? undefined : shots" />
          </div>
        </section>

        <section :class="{ away: active !== 2 }" @focusin="reveal(2)">
          <div class="map">
            <div v-if="!drawn && active === 2" class="bars" aria-hidden="true"><i v-for="(h, i) in whole" :key="i" :class="{ kept: found.some((f) => i / whole.length >= f.from && i / whole.length <= f.to) }" :style="{ height: `${h * REACH * RAISED * 200}%` }" /></div>
            <button
              v-for="(f, i) in found"
              :key="f.phrase"
              class="found"
              :class="{ marked: !drawn && active === 2 }"
              :style="{ left: `${(f.from + f.to) * 50}%`, width: `${(f.to - f.from) * 100}%`, height: `calc(${f.peak * REACH * RAISED * 200}% + 40px)` }"
              :aria-label="`Show moment ${i + 1} of ${found.length} as a clip`"
              @pointerenter="curtain?.mark(i)"
              @focus="curtain?.mark(i)"
              @click="open(f.phrase)"
            />
          </div>
          <div class="end unseen" data-part="bring">
            <h2>Soundbite finds the best&nbsp;moments.</h2>
            <button class="primary" @click="studio">Upload an episode</button>
          </div>
        </section>
      </div>
    </main>
    <footer>
      <p>Nothing is posted for you. AssemblyAI transcribes your audio. Claude reads the transcript and picks.</p>
      <span>Day 39 of 40 for 40</span>
      <a href="https://www.twitch.tv/40for40">Stream</a>
      <a href="https://github.com/build40for40/day39">Code</a>
      <a href="https://github.com/build40for40/day39/blob/main/LICENSE">MIT licence</a>
      <a href="https://build40for40.com">All 40 days</a>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  --gutter: 48px;
  background: var(--deep);
}

.track {
  height: 300vh;
  height: 300svh;
}

.pin {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
}

[data-part] {
  transition: opacity 0.28s;
}

.unseen {
  opacity: 0;
}

.sound,
.cue {
  transition-duration: 0.12s;
}

.curtain {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.plain {
  inset: 11% 0 auto;
  height: 50%;
  overflow: hidden;
  background: repeating-linear-gradient(90deg, #17222b 0 3px, #2b4152 7px 9px, #0d141a 16px 19px);
}

.plain i {
  position: absolute;
  inset: 0 auto 0 50%;
  aspect-ratio: 1;
  transform: translateX(-50%);
  background-size: 400% 200%;
  mask: linear-gradient(90deg, transparent, #000 25% 75%, transparent);
}

.plain i:nth-child(2) {
  margin-left: -36vw;
  background-position-y: 100%;
  filter: blur(18px);
}

.plain i:nth-child(3) {
  margin-left: 36vw;
  background-position-y: 100%;
  filter: blur(18px);
}

.bar {
  position: absolute;
  z-index: 3;
  inset: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 72px;
  padding: 0 var(--gutter);
}

.mark {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: var(--touch);
  font-size: 20px;
  font-weight: var(--weight-display);
  text-decoration: none;
}

section {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  z-index: 1;
  pointer-events: none;
}

section > * {
  pointer-events: auto;
}

section.away,
section.away > * {
  pointer-events: none;
}

h1,
h2 {
  font-weight: var(--weight-display);
  font-stretch: normal;
  letter-spacing: var(--tracking-display);
  text-wrap: balance;
}

h1 {
  font-size: clamp(34px, min(5vw, 8vh), 68px);
  line-height: 1.04;
}

h2 {
  font-size: clamp(30px, min(3.6vw, 7vh), 56px);
  line-height: 1.07;
}

p {
  margin: 0;
}

button {
  min-height: var(--touch);
  border-radius: var(--radius-button);
  font-size: 15px;
  font-weight: var(--weight-strong);
}

button.primary {
  min-height: 60px;
  padding: 0 36px;
  font-size: 18px;
  font-weight: var(--weight-strong);
}

button.primary:hover:not(:disabled) {
  background: var(--white);
  border-color: var(--white);
}

.nav,
.second {
  border: var(--outline) solid var(--ice);
  color: var(--ice);
  padding: 0 20px;
}

.second:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ice) 14%, transparent);
}

.nav {
  border-color: transparent;
  padding: 0 4px;
}

.strip,
.map {
  position: relative;
  flex: 1;
  min-height: 0;
  margin-top: 11vh;
  margin-top: 11svh;
}

.map {
  margin-top: 13vh;
  margin-top: 13svh;
}

.strip {
  --band: 96px;
}

.scrub {
  position: absolute;
  inset: 0 0 var(--band);
  cursor: ew-resize;
  touch-action: pan-y;
}

.scrub:focus-visible {
  outline-offset: -6px;
}

.away .scrub {
  outline: none;
}

.sound {
  position: absolute;
  left: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  height: var(--band);
  transform: translateX(clamp(var(--gutter), var(--middle) - 50%, 100vw - var(--gutter) - 100%));
}

.toggle {
  display: grid;
  place-items: center;
  width: var(--touch);
  padding: 0;
  border: var(--outline) solid var(--ice);
  border-radius: 50%;
}

.away .sound button {
  pointer-events: none;
}

.toggle path {
  fill: var(--ice);
  stroke: var(--ice);
  stroke-width: 2.4;
  stroke-linejoin: round;
}

.wave {
  width: 336px;
  height: calc(var(--band) - 20px);
  margin: 0 26px;
}

.at {
  width: 38px;
  margin-right: 20px;
  color: var(--muted);
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}

.cue {
  position: absolute;
  z-index: 3;
  top: 24px;
  left: 50%;
  color: var(--muted);
  font-size: 16px;
  line-height: 24px;
  white-space: nowrap;
  pointer-events: none;
  transform: translateX(-50%);
}

.floor {
  padding: clamp(10px, 2.4vh, 24px) var(--gutter) clamp(16px, 4vh, 40px);
  text-align: center;
}

.find,
.end {
  display: grid;
  justify-items: center;
}

.find p,
footer {
  color: var(--muted);
}

.find p {
  font-size: 18px;
  line-height: 26px;
  margin: 12px 0 24px;
  text-wrap: balance;
}

small {
  margin-top: 14px;
  color: var(--muted);
  font-size: 16px;
  line-height: 22px;
}

.again {
  border: 0;
  padding: 0;
  color: var(--ice);
  text-decoration: underline;
  text-underline-offset: 5px;
}

.found {
  position: absolute;
  top: 50%;
  min-width: var(--touch);
  padding: 0;
  border: 0;
  background: none;
  transform: translate(-50%, -50%);
}

.marked {
  border-inline: 1px solid var(--ice);
  border-radius: 0;
}

.bars {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 100%;
}

.bars i {
  width: 2px;
  background: var(--ice);
  opacity: 0.3;
}

.bars .kept {
  opacity: 1;
}

.stage {
  position: absolute;
  inset: 0 var(--gutter);
}

.words {
  position: absolute;
  z-index: 1;
  top: 50%;
  left: 7%;
  transform: translateY(-50%);
  width: min(34vw, 500px);
}

.choices {
  display: grid;
  justify-items: start;
  gap: 12px;
  margin-top: 28px;
}

.stage > .clip {
  position: absolute;
  top: 10.5%;
  left: 62%;
  height: 80%;
  transform: translateX(-50%);
}

.end {
  gap: clamp(20px, 3.4vh, 32px);
  padding: clamp(12px, 2.6vh, 28px) var(--gutter) clamp(28px, 6vh, 60px);
  text-align: center;
}

footer {
  background: color-mix(in srgb, var(--deep) 45%, black);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 24px;
  padding: 24px var(--gutter);
  font-size: 16px;
}

footer p {
  margin-right: auto;
}

footer a {
  display: inline-flex;
  align-items: center;
  min-height: var(--touch);
  text-underline-offset: 4px;
}

@media (min-width: 701px) and (max-height: 760px) {
  .strip {
    --band: 68px;
  }

  .floor {
    padding: 6px var(--gutter) 14px;
  }

  h1 {
    font-size: 44px;
  }

  .find p {
    margin: 6px 0 14px;
  }

  small {
    margin-top: 8px;
  }

  button.primary {
    min-height: 52px;
  }
}

@media (max-width: 899px) {
  .stage {
    inset: calc(8% + 14px) var(--gutter) 24px;
    display: flex;
    flex-direction: column-reverse;
    align-items: center;
    gap: 34px;
  }

  .words {
    position: static;
    width: 100%;
    transform: none;
    text-align: center;
  }

  .words h2 {
    font-size: clamp(26px, 7.4vw, 40px);
  }

  .choices {
    justify-items: stretch;
    gap: 4px;
    width: min(100%, 420px);
    margin: 18px auto 0;
  }

  .again {
    justify-self: center;
  }

  .stage > .clip {
    position: relative;
    top: auto;
    left: auto;
    flex: 1;
    min-height: 0;
    height: auto;
    transform: none;
  }
}

@media (max-width: 700px) {
  .bars i:not(:nth-child(4n + 1)) {
    display: none;
  }

  .landing {
    --gutter: 20px;
  }

  .bar {
    height: 60px;
  }

  .strip,
  .map {
    margin-top: 88px;
  }

  .strip {
    --band: 72px;
  }

  .toggle {
    flex: none;
  }

  .wave {
    flex: 1;
    width: auto;
    height: 52px;
    margin: 0 18px;
  }

  .sound {
    right: 0;
    padding: 0 var(--gutter);
    transform: none;
  }

  .at {
    margin-right: 10px;
  }

  .second {
    padding: 0 12px;
  }

  .cue {
    top: 59px;
  }

  .floor {
    padding: 14px var(--gutter) 24px;
  }

  .find p {
    font-size: 16px;
    line-height: 24px;
  }

  .find,
  .end {
    justify-items: stretch;
  }

  .end {
    padding-bottom: 40px;
  }

  footer {
    gap: 0 20px;
  }

  footer p {
    margin-bottom: 6px;
  }

  footer span {
    width: 100%;
  }
}

@media (max-width: 350px) {
  .wave {
    margin: 0 14px;
  }

  .at {
    margin-right: 4px;
  }

  .second {
    padding: 0 8px;
  }
}

@media (max-width: 700px) and (max-height: 700px) {
  .cue {
    display: none;
  }

  .strip,
  .map {
    margin-top: 60px;
  }

  .strip {
    --band: 56px;
  }

  .floor {
    padding: 4px var(--gutter) 12px;
  }

  h1 {
    font-size: 30px;
  }

  .find p {
    margin: 6px 0 10px;
    font-size: 15px;
    line-height: 21px;
  }

  small {
    margin-top: 6px;
    font-size: 15px;
  }

  button.primary {
    min-height: 52px;
  }

  .stage {
    gap: 18px;
    bottom: 8px;
  }

  .choices {
    margin-top: 10px;
    gap: 0;
  }

  .end {
    gap: 14px;
    padding-bottom: 24px;
  }

  footer {
    gap: 0 16px;
  }
}
</style>

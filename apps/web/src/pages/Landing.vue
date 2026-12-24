<script setup lang="ts">
import { computed, ref } from "vue";
import room from "../assets/landing/room-1600.avif";
import roomLarge from "../assets/landing/room-2880.avif";
import Clip from "../components/landing/Clip.vue";
import { phrases, timecode } from "../components/landing/episode.ts";
import { useRoom } from "../components/landing/room.ts";
import Logo from "../components/Logo.vue";
import { go } from "../router.ts";

const studio = () => go("/studio");

const page = ref<HTMLElement>();
const canvas = ref<HTMLCanvasElement>();
const photo = ref<HTMLImageElement>();
const { phrase, clip, now, dragging, scenes, cut, drag, show, next } = useRoom(page, canvas, photo);

const picked = computed(() => phrases[phrase.value]!);
const scene = (opacity: number) => ({ opacity, pointerEvents: opacity < 0.4 ? ("none" as const) : undefined });
const reveal = (i: number) => scenes[i]! < 0.5 && show(i);

const cutTo = ref("");
function slide(e: PointerEvent) {
  const start = e.type === "pointerdown";
  const track = e.currentTarget as HTMLElement;
  if (start) track.setPointerCapture(e.pointerId);
  if (start || dragging.value) drag(e.clientX - track.getBoundingClientRect().left, start);
}
</script>

<template>
  <div class="landing soundbite">
    <div ref="page" class="pinned">
      <div class="stage">
        <img
          ref="photo"
          class="room"
          :src="room"
          :srcset="`${room} 1600w, ${roomLarge} 2880w`"
          sizes="(max-width: 700px) 1600px, max(101vw, 181svh)"
          width="5504"
          height="3072"
          fetchpriority="high"
          alt="A woman in headphones talks into a microphone, small in a huge dark room."
        />
        <canvas ref="canvas" aria-hidden="true" />
        <Clip class="cut" v-bind="clip" />

        <header class="bar">
          <a class="mark" href="/day39/" @click.prevent="go('/')"><Logo /> Soundbite</a>
          <button class="nav" data-shade="" @click="studio">Open the studio</button>
        </header>

        <main>
          <section class="scene" :style="scene(scenes[0]!)" @focusin="reveal(0)">
            <div class="copy" data-shade="0">
              <h1><span>Turn your podcast</span> <span>into clips.</span></h1>
              <p>Upload an episode. Soundbite finds the best moments and makes clips and quote cards, ready to post.</p>
              <button class="primary" @click="studio">Upload an episode</button>
              <p class="limits">Up to 2 GB. 5 uploads every 30 days.</p>
            </div>
            <div class="hangs" data-slot>
              <button class="press" :class="{ busy: clip.busy }" aria-label="Cut the next clip" @click="cutTo = `Clip cut at ${next()}`">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" /><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /></svg>
              </button>
            </div>
            <p class="told" role="status">{{ cutTo }}</p>
          </section>

          <section class="scene" :style="scene(scenes[1]!)" @focusin="reveal(1)">
            <h2 data-shade="1"><span>Soundbite picks the moment.</span> <span>You can move it.</span></h2>
            <div class="track" :class="{ dragging }" @pointerdown="slide" @pointermove="slide">
              <input
                type="range"
                min="0"
                :max="phrases.length - 1"
                :value="phrase"
                aria-label="Moment to cut"
                :aria-valuetext="`${timecode(picked.from)} to ${timecode(picked.to)}`"
                @input="cut(Number(($event.target as HTMLInputElement).value))"
              />
              <span class="handle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h20M7 7l-5 5 5 5M17 7l5 5-5 5" /></svg></span>
              <span class="now" aria-hidden="true">{{ now }}</span>
            </div>
            <div class="rests" data-slot />
            <div class="ending" data-shade="1">
              <button class="primary" @click="studio">Upload an episode</button>
              <p class="limits">Up to 2 GB. 5 uploads every 30 days.</p>
            </div>
          </section>
        </main>
      </div>
    </div>

    <footer>
      <p>AssemblyAI transcribes, Claude picks. Nothing is posted for you.</p>
      <p class="links">
        <span>Day 39 of <a href="https://build40for40.com">40 for 40</a></span>
        <a href="https://www.twitch.tv/40for40">Stream</a>
        <a href="https://github.com/build40for40/day39">Code</a>
        <a href="https://github.com/build40for40/day39/blob/main/LICENSE">MIT licence</a>
      </p>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  --gutter: clamp(20px, 5vw, 72px);
  overflow-x: clip;
  background: color-mix(in srgb, var(--deep) 55%, black);
  font-size: 16px;
  line-height: 24px;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}

.pinned {
  position: relative;
  height: 200svh;
}

.stage {
  position: sticky;
  top: 0;
  height: 100svh;
  overflow: clip;
}

.room {
  position: absolute;
  max-width: none;
  opacity: calc(1 - var(--gone, 0));
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.cut {
  position: absolute;
  left: var(--clip-x);
  top: var(--clip-y);
  width: var(--clip-w);
  clip-path: inset(0 0 calc((1 - var(--opened, 0)) * 100%));
}

.scene {
  position: absolute;
  inset: 0;
}

.bar {
  position: absolute;
  z-index: 1;
  inset: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px var(--gutter);
  pointer-events: none;
}

.bar > * {
  pointer-events: auto;
}

.mark {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: var(--touch);
  text-decoration: none;
  font-size: 20px;
  font-weight: var(--weight-display);
}

.landing button {
  min-height: var(--touch);
  border: 0;
  border-radius: var(--radius-button);
  background: none;
  color: var(--ice);
  font-size: 15px;
  font-weight: var(--weight-strong);
}

.landing button:hover {
  color: var(--white);
}

.landing .nav {
  padding: 0;
}

.landing .primary {
  min-height: 52px;
  padding: 0 24px;
  background: var(--ice);
  color: var(--night);
}

.landing .primary:hover {
  background: var(--white);
  color: var(--night);
}

.landing :is(a, button):focus-visible {
  outline: 2px solid var(--ice);
  outline-offset: 4px;
  border-radius: var(--radius-button);
}

h1,
h2 {
  margin: 0;
  font-weight: var(--weight-display);
  font-stretch: 100%;
  letter-spacing: var(--tracking-display);
}

h1 {
  font-size: clamp(34px, min(5vw, 9.5svh), 76px);
  line-height: 1.03;
}

h2 {
  position: absolute;
  inset: 11.5svh var(--gutter) auto;
  text-align: center;
  font-size: clamp(26px, min(3.7vw, 7svh), 60px);
  line-height: 1.08;
}

h1 span {
  display: block;
}

.copy {
  position: absolute;
  left: var(--gutter);
  top: 13svh;
}

.copy p {
  max-width: 26em;
  margin: 24px 0 32px;
  text-wrap: pretty;
  font-size: 18px;
  line-height: 28px;
  color: var(--muted);
}

.landing .limits {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  color: var(--muted);
}

.copy .limits {
  margin-top: 16px;
}

.landing .press {
  position: absolute;
  right: 14px;
  top: -56px;
  isolation: isolate;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 50%;
  color: var(--night);
  pointer-events: auto;
  transition:
    scale 0.25s,
    opacity 0.25s;
}

.landing .press:hover {
  color: var(--night);
  scale: 1.12;
}

.landing .press:focus-visible {
  outline-offset: 0;
  border-radius: 50%;
}

.landing .press.busy {
  scale: 0.4;
  opacity: 0;
}

.press::before,
.press::after {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 6px;
  border-radius: 50%;
  background: var(--ice);
}

.press::after {
  background: none;
  border: 1.5px solid var(--ice);
  animation: invite 2.8s ease-out infinite;
}

@keyframes invite {
  from {
    opacity: 0.8;
  }

  70%,
  to {
    scale: 1.7;
    opacity: 0;
  }
}

.press svg,
.handle svg {
  width: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.told {
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  margin: 0;
  clip-path: inset(50%);
}

.hangs,
.rests {
  position: absolute;
  aspect-ratio: 9 / 16;
  height: var(--tall);
  pointer-events: none;
}

.hangs {
  --tall: 48svh;
  left: calc(var(--mouth) - 45svh - var(--tall) * 9 / 16);
  top: 42svh;
}

.scene {
  --line: 33.5svh;
  --reach: 52svh;
}

.rests {
  --tall: var(--reach);
  left: var(--gutter);
  top: var(--line);
}

.ending {
  position: absolute;
  top: calc(var(--line) + var(--reach) + 20px);
  left: 50%;
  display: grid;
  justify-items: center;
  gap: 8px;
  width: max-content;
  translate: -50%;
}

.track {
  position: absolute;
  inset: calc(var(--line) - 12svh) 0 0;
  cursor: grab;
  touch-action: pan-y;
}

.dragging {
  cursor: grabbing;
}

.track input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  pointer-events: none;
}

.handle,
.now {
  position: absolute;
  left: var(--handle-x);
  translate: -50% -50%;
}

.handle {
  top: 12svh;
  display: grid;
  place-items: center;
  width: 44px;
  height: 24px;
  border-radius: 12px;
  background: var(--ice);
  color: var(--night);
}

.track:has(input:focus-visible) .handle {
  outline: 2px solid var(--white);
  outline-offset: 4px;
}

.now {
  top: 0;
  color: var(--ice);
  opacity: 0;
  transition: opacity 0.2s;
}

.dragging .now {
  opacity: 1;
}

footer {
  padding: 8px var(--gutter);
  text-align: center;
  font-size: 15px;
}

footer p {
  margin: 0;
  color: var(--muted);
}

footer .links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0 24px;
  line-height: var(--touch);
}

footer a {
  display: inline-block;
  color: var(--ice);
  text-underline-offset: 3px;
}

footer a:hover {
  color: var(--white);
}

@media (max-aspect-ratio: 9/10) {
  h2 span {
    display: block;
  }

  .copy {
    top: 9svh;
    right: var(--gutter);
  }

  .copy p {
    margin: 12px 0 20px;
    font-size: 16px;
    line-height: 24px;
  }

  .copy .limits {
    margin-top: 12px;
  }

  .hangs {
    --tall: min(80vw, 40svh);
    left: var(--gutter);
    top: 55svh;
  }

  h2 {
    top: 13.2svh;
  }

  .scene {
    --line: 31svh;
    --reach: min(112vw, 52svh);
  }

  footer .links {
    gap: 0 18px;
  }
}

@media (max-height: 560px) {
  .copy {
    top: 16svh;
  }

  .copy p {
    max-width: 17em;
    margin: 8px 0 12px;
    font-size: 16px;
    line-height: 22px;
  }

  .copy .limits {
    max-width: none;
    margin: 8px 0 0;
  }

  .landing .copy .primary {
    min-height: var(--touch);
  }

  h2 {
    top: 14svh;
  }

  .scene {
    --line: 40svh;
    --reach: 42svh;
  }

  .ending {
    top: calc(var(--line) + var(--reach) + 10px);
    grid-auto-flow: column;
    align-items: center;
    gap: 16px;
  }

  .landing .ending .primary {
    min-height: var(--touch);
  }
}

@media (prefers-reduced-motion: reduce) {
  .press::after {
    animation: none;
    opacity: 0;
  }
}
</style>

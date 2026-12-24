<script setup lang="ts">
import { MIN_CLIP_MS } from "@day39/core";
import { computed, ref, shallowRef } from "vue";
import Logo from "../components/Logo.vue";
import Clip from "../components/landing/Clip.vue";
import Room, { type Now } from "../components/landing/Room.vue";
import { clock, MOMENT, SECONDS, type Stretch } from "../components/landing/episode.ts";
import { clamp, opened, smooth } from "../components/landing/room.ts";
import { go } from "../router.ts";

const studio = () => go("/studio");

const room = ref<InstanceType<typeof Room>>();
const now = shallowRef<Now>({
  ...{ act: 0, time: 0, heard: 0, lift: 0, foundLift: 0, playhead: { x: 0, top: 0 }, cutX: 0, edges: [0, 0], closing: false, cuts: 1 },
  ...{ scrubbing: false, still: false },
});
/** What the clip is cut from. The brackets move its ends. */
const moment = ref<Stretch>({ ...MOMENT });
const length = computed(() => (moment.value.to - moment.value.from).toFixed(1));
const paused = ref(false);
const tilt = ref({ x: 0, y: 0 });

const onStage = computed(() => now.value.act < 0.12);
const settling = computed(() => now.value.act > 1.6 && now.value.act < 2.32);
const made = computed(() => now.value.act > 2.35);
const trimming = computed(() => now.value.act > 1.68 && now.value.act < 2.18);
/** On a phone it waits until it has cleared the Pause button. */
const last = computed(() => now.value.act > (innerWidth > 760 ? 3.2 : 4));

/** The clip turns a little towards the pointer. */
function lean(e: PointerEvent) {
  if (e.pointerType === "mouse" && !now.value.still) tilt.value = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 };
}

/** How far past the moment a bracket can go, in seconds, and how close to the edge of the screen, in pixels. */
const REACH = 2;
const EDGE = 48;

function trim(end: "from" | "to", at: number) {
  const { from, to } = moment.value;
  const { timeAt } = room.value!;
  const shortest = MIN_CLIP_MS / 1000;
  moment.value =
    end === "from"
      ? { from: clamp(at, Math.max(MOMENT.from - REACH, timeAt(EDGE)), to - shortest), to }
      : { from, to: clamp(at, from + shortest, Math.min(MOMENT.to + REACH, timeAt(innerWidth - EDGE))) };
}

/** Brings the brackets on screen for someone who got to them with the keyboard. */
function showMoment() {
  const section = document.querySelector<HTMLElement>(".moment")!;
  const [from, to] = section.dataset.act!.split(" ").map(Number) as [number, number];
  const run = section.offsetHeight - innerHeight;
  scrollTo({ top: section.offsetTop + (run * (1.95 - from)) / (to - from), behavior: "instant" });
}

function drag(end: "from" | "to", e: PointerEvent) {
  if ((e.currentTarget as Element).hasPointerCapture(e.pointerId)) trim(end, room.value!.timeAt(e.clientX));
}

const grab = (e: PointerEvent) => (e.currentTarget as Element).setPointerCapture(e.pointerId);
</script>

<template>
  <div class="landing soundbite">
    <Room ref="room" :moment="moment" :paused="paused" @now="now = $event">
      <header class="bar">
        <a class="mark" data-clear href="/day39/" @click.prevent="go('/')"><Logo /> Soundbite</a>
        <a class="link" data-clear href="/day39/studio" @click.prevent="studio">Studio</a>
      </header>

      <div class="rail">
        <div class="player">
          <button
            v-if="!now.still"
            class="toggle"
            :aria-label="paused ? 'Play the animation' : 'Pause the animation'"
            @click="paused = !paused"
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path :d="paused ? 'M4 2v12l10-6z' : 'M3 2h3v12H3zM10 2h3v12h-3z'" /></svg>
            {{ paused ? "Play" : "Pause" }}
          </button>
          <span class="sample" :class="{ gone: !onStage }">Sample episode</span>
        </div>
      </div>

      <main>
        <section class="hero" data-act="0">
          <h1 class="display" data-clear><span>Turn your podcast</span> <span>into clips.</span></h1>
          <p class="lead" data-clear>Upload an episode. Soundbite finds the best moments and makes clips and quote cards, ready to post.</p>
          <div class="start" data-clear>
            <button class="primary" @click="studio">Upload an episode</button>
            <p class="note">Up to 2 GB. 5 uploads every 30 days.</p>
          </div>
          <div
            class="lifted"
            :style="{ '--x': `${now.cutX}px`, opacity: !onStage ? 0 : now.closing ? opened(now.lift) : 1 }"
            data-cut
            aria-hidden="true"
          >
            <Clip :who="now.cuts % 2 ? 'her' : 'him'" :clip="MOMENT" :heard="now.heard" :open="now.closing ? 1 : opened(now.lift)" />
          </div>
          <div
            class="scrub"
            :class="{ gone: !onStage, up: now.scrubbing && now.lift < 0.12 }"
            :style="{ left: `${now.playhead.x}px`, top: `${now.playhead.top}px` }"
            role="slider"
            tabindex="0"
            aria-label="Move through the sample episode"
            aria-valuemin="0"
            :aria-valuemax="Math.floor(SECONDS)"
            :aria-valuenow="Math.floor(now.time)"
            :aria-valuetext="clock(now.time)"
            @keydown.right.prevent="room!.nudge(1)"
            @keydown.up.prevent="room!.nudge(1)"
            @keydown.left.prevent="room!.nudge(-1)"
            @keydown.down.prevent="room!.nudge(-1)"
          >
            {{ clock(now.time) }}
          </div>
          <div class="floor" data-floor />
        </section>

        <section class="moment" data-act="1.75 2.9">
          <div class="pin" @pointermove="lean">
            <h2 class="display top" :class="{ gone: !settling }" :data-clear="settling ? '' : null">
              <span>Soundbite finds the best moments.</span> <span>You can trim them.</span>
            </h2>
            <p class="length" :class="{ gone: !trimming }" :data-clear="trimming ? '' : null">
              <b>{{ length }} seconds</b>
              <span>Drag to trim</span>
            </p>

            <div
              v-for="{ end, name, edge } in [
                { end: 'from', name: 'Start of the clip', edge: now.edges[0] },
                { end: 'to', name: 'End of the clip', edge: now.edges[1] },
              ] as const"
              :key="end"
              class="handle"
              :class="{ gone: !trimming }"
              :style="{ left: `${edge}px` }"
              data-handle
              role="slider"
              tabindex="0"
              :aria-label="name"
              aria-valuemin="0"
              :aria-valuemax="Math.floor(SECONDS)"
              :aria-valuenow="moment[end].toFixed(1)"
              :aria-valuetext="clock(moment[end], 1)"
              @focus="trimming || showMoment()"
              @pointerdown="grab"
              @pointermove="drag(end, $event)"
              @keydown.right.prevent="trim(end, moment[end] + 0.2)"
              @keydown.up.prevent="trim(end, moment[end] + 0.2)"
              @keydown.left.prevent="trim(end, moment[end] - 0.2)"
              @keydown.down.prevent="trim(end, moment[end] - 0.2)"
            >
              <span :data-clear="trimming ? '' : null">{{ clock(moment[end], 1) }}</span>
            </div>

            <div class="pair" :style="{ '--lean-x': tilt.x, '--lean-y': tilt.y }">
              <div class="made">
                <Clip who="him" :clip="moment" :heard="now.heard" :open="now.foundLift" />
                <div class="strip" data-strip />
              </div>
              <div class="post" :class="{ gone: !made }" :data-clear="made ? '' : null">
                <h2 class="display">Each moment becomes a clip.</h2>
              </div>
            </div>
          </div>
        </section>

        <section class="last" :class="{ gone: !last }" data-act="5">
          <h2 class="display" :data-clear="now.act > 3.7 ? 'wide' : null">Try it with your next episode.</h2>
          <button class="primary" :data-clear="now.act > 3.7 ? 'wide' : null" @click="studio">Upload an episode</button>
        </section>
      </main>
    </Room>

    <footer class="foot">
      <p>Day 39 of 40 for 40. AssemblyAI transcribes your audio and Claude picks from the transcript. Nothing is posted for you.</p>
      <nav aria-label="About this project">
        <a href="https://www.twitch.tv/40for40">Stream</a>
        <a href="https://github.com/build40for40/day39">Code</a>
        <a href="https://github.com/build40for40/day39/blob/main/LICENSE">MIT licence</a>
        <a href="https://build40for40.com">All 40 days</a>
      </nav>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  --gutter: clamp(20px, 5vw, 72px);
  --screen: 100vh;
  font-size: 16px;
}

@supports (height: 100svh) {
  .landing {
    --screen: 100svh;
  }
}

.bar {
  position: absolute;
  z-index: 2;
  inset: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px var(--gutter);
}

.mark,
.link {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: var(--touch);
  text-decoration: none;
}

.mark {
  font-size: 22px;
  font-weight: var(--weight-display);
  letter-spacing: var(--tracking-display);
}

.link {
  color: var(--ice);
}

.link:hover {
  color: var(--white);
}

.landing :is(a, button):focus-visible {
  outline: 2px solid var(--white);
  outline-offset: 4px;
  border-radius: 2px;
}

.display {
  font-size: clamp(44px, 5.4vw, 76px);
  font-weight: var(--weight-display);
  line-height: 1.02;
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.note {
  margin: 0;
  color: var(--muted);
  text-wrap: balance;
}

.landing button.primary {
  min-height: 56px;
  padding: 0 28px;
  border: 0;
  border-radius: var(--radius-button);
  background: var(--ice);
  color: var(--night);
  font-size: 17px;
  font-weight: var(--weight-strong);
}

.landing button.primary:hover {
  background: var(--white);
}

.hero,
.last,
.pin {
  position: relative;
  height: var(--screen);
  min-height: 560px;
}

.hero {
  touch-action: pan-y pinch-zoom;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 26px;
  padding: 13vh var(--gutter) 0;
}

.hero .display span,
.top span {
  display: block;
}

.lead {
  max-width: min(27em, 52vw - var(--gutter));
  margin: 0;
  font-size: clamp(17px, 1.4vw, 20px);
  line-height: 1.45;
  text-wrap: pretty;
}

.rail {
  position: absolute;
  z-index: 2;
  inset: 0;
  pointer-events: none;
}

.player {
  position: sticky;
  top: calc(var(--screen) - 64px);
  display: flex;
  align-items: center;
  gap: 16px;
  width: fit-content;
  margin-left: var(--gutter);
  color: var(--muted);
  font-size: 14px;
}

.toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 92px;
  height: var(--touch);
  padding: 0 16px 0 14px;
  border: 1.5px solid color-mix(in srgb, var(--ice) 24%, transparent);
  border-radius: var(--radius-button);
  background: color-mix(in srgb, var(--night) 70%, transparent);
  color: var(--muted);
  font-size: 14px;
  pointer-events: auto;
}

.toggle:hover {
  color: var(--white);
}

.toggle svg {
  fill: currentColor;
}

.lifted {
  --width: min((82vh - 88px) * 9 / 16, 48vw - 56px - var(--gutter));
  position: absolute;
  bottom: 18vh;
  left: clamp(52vw + 56px, var(--x) - var(--width) / 2, 100vw - var(--gutter) - var(--width));
  width: var(--width);
  pointer-events: none;
}

.scrub {
  position: absolute;
  padding: 0 8px;
  opacity: 0;
  font-size: 18px;
  font-weight: var(--weight-strong);
  line-height: 24px;
  font-variant-numeric: tabular-nums;
  translate: -50% calc(-100% - 8px);
  pointer-events: none;
}

.scrub.up,
.scrub:focus-visible {
  opacity: 1;
}

.scrub:focus-visible {
  outline: 2px solid var(--white);
  border-radius: var(--radius-button);
}

.floor {
  position: absolute;
  bottom: 20px;
  height: 44px;
}

.start {
  display: grid;
  gap: 12px;
  justify-items: start;
}

.moment {
  height: calc(var(--screen) * 2);
}

.pin {
  position: sticky;
  top: 0;
  overflow: clip;
}

.gone {
  opacity: 0;
  pointer-events: none;
}

.top,
.length,
.post,
.scrub,
.sample,
.handle,
.last {
  transition: opacity 0.35s;
}

.moment .pin {
  text-align: center;
}

.top {
  position: absolute;
  inset: 9vh var(--gutter) auto;
}

.length {
  position: absolute;
  inset: 86vh var(--gutter) auto;
  margin: 0;
  color: var(--muted);
}

.length b {
  display: block;
  color: var(--white);
  font-size: clamp(22px, 2.1vw, 30px);
  font-weight: var(--weight-display);
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

.length span {
  color: var(--ice);
  font-size: 20px;
}

.handle span {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  translate: -50%;
  font-size: 17px;
  font-variant-numeric: tabular-nums;
}

.handle {
  position: absolute;
  z-index: 1;
  top: 31vh;
  bottom: 17vh;
  width: var(--touch);
  translate: -50%;
  cursor: ew-resize;
  user-select: none;
  touch-action: pan-y;
}

.handle::after {
  content: "";
  position: absolute;
  top: calc(50% - 22px);
  left: calc(50% - 7px);
  width: 14px;
  height: 44px;
  border-radius: 7px;
  background: var(--ice);
}

.handle:hover::after,
.handle:active::after {
  background: var(--white);
}

.handle:focus-visible {
  outline: 2px solid var(--white);
  outline-offset: -2px;
  border-radius: var(--radius-button);
}

.pair {
  --tall: min(78vh, 70vw);
  --width: calc(var(--tall) * 9 / 16);
  position: absolute;
  inset: 11vh var(--gutter) auto;
  height: var(--tall);
  text-align: left;
  pointer-events: none;
}

.made {
  position: absolute;
  right: 6vw;
  width: var(--width);
}

.made > .clip {
  transform: perspective(1400px) rotateY(calc(var(--lean-x) * 8deg)) rotateX(calc(var(--lean-y) * -6deg));
  transition: transform 0.4s ease-out;
}

/* The heading starts level with the footage, and the cut runs into its lower edge. */
.post {
  position: absolute;
  top: 14%;
  width: 44vw;
}

.strip {
  position: absolute;
  top: 48%;
  right: calc(100% + 14px);
  width: calc(100vw - 2 * var(--gutter) - 6vw - var(--width) - 14px);
  height: 36%;
}

.last {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 36px;
  padding: 15vh var(--gutter) 0;
  text-align: center;
}

.foot {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 32px;
  padding: 20px var(--gutter);
  color: var(--muted);
}

.foot p {
  max-width: 38em;
  margin: 0;
}

.foot nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0 28px;
}

.foot a {
  color: var(--ice);
  line-height: var(--touch);
  text-decoration: none;
}

.foot a:hover {
  color: var(--white);
  text-decoration: underline;
  text-underline-offset: 4px;
}

@media (max-width: 760px) {
  .hero {
    gap: 14px;
    padding-top: 80px;
  }

  .hero .display {
    font-size: min(10.4vw, 46px);
  }

  .lead {
    max-width: none;
    font-size: 16px;
  }

  .hero .start {
    gap: 8px;
    padding-top: 4px;
  }

  .landing .hero button.primary {
    min-height: 52px;
  }

  .last {
    padding-top: 23vh;
  }

  .lifted {
    --top: 384px;
    --width: calc((var(--screen) - var(--top) - 76px) * 9 / 16);
    top: var(--top);
    bottom: auto;
    left: calc(50vw - var(--width) / 2);
  }

  .floor {
    bottom: 72px;
  }

  .top,
  .post .display,
  .last .display {
    font-size: min(9.8vw, 44px);
  }

  .top {
    font-size: min(8.4vw, 36px);
  }

  .length {
    top: 82vh;
  }

  .handle {
    bottom: 23vh;
  }

  .pair {
    --tall: 58vh;
    top: 8vh;
    height: 80vh;
    text-align: center;
  }

  .post {
    top: 0;
    width: 100%;
  }

  .made {
    top: 13vh;
    right: calc(50% - var(--width) / 2);
  }

  .strip {
    top: calc(100% + 10px);
    right: 0;
    width: 100%;
    height: 8vh;
  }

  .foot {
    padding-top: 28px;
  }
}
</style>

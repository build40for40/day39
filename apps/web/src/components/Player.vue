<script setup lang="ts">
// The stage and its transport. The stage shows the episode with its subtitles, or the highlight being worked on in one of its
// layouts: video, audiogram or card. Clip layouts are drawn frame by frame with the recorder's own drawClipFrame, so the
// preview is what downloads. Controls and keys follow the studio's trimmer: Space or K plays, the arrows step a frame,
// I and O set the in and out points.
import { captionAt } from "@day39/core";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useEditor, type StageView } from "../lib/editor.ts";
import { seconds, time } from "../lib/format.ts";
import { clipCaptions, drawClipFrame, fontsReady, LEAD_IN_MS, LEAD_OUT_MS, type ClipLayout } from "../lib/render.ts";

const editor = useEditor();
const media = ref<HTMLMediaElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const showSubtitles = ref(true);
const playing = ref(false);
const cardUrl = ref<string | null>(null);
let stopAt: number | null = null;
let frame = 0;

const isVideo = computed(() => editor.episode.value?.mediaKind === "video");
const view = editor.view;
const target = editor.preview;
const layout = computed<ClipLayout | null>(() => (view.value === "video" || view.value === "audiogram" ? view.value : null));
const caption = computed(() => (showSubtitles.value ? (captionAt(editor.captions.value, editor.currentMs.value)?.text ?? "") : ""));
const spec = computed(() => (target.value && layout.value ? editor.clipSpec(target.value, layout.value) : null));
const captions = computed(() => (spec.value ? clipCaptions(spec.value) : []));

const VIEWS = computed(() => {
  const all: { id: StageView; label: string; hint: string }[] = [
    { id: "episode", label: "Episode", hint: "The whole episode with subtitles" },
    { id: "video", label: "Video", hint: "Video, sound and captions" },
    { id: "audiogram", label: "Audiogram", hint: "Sound, a waveform and captions" },
    { id: "card", label: "Card", hint: "A still card with the quote" },
  ];
  return isVideo.value ? all : all.filter((v) => v.id !== "video");
});
// An audio episode has no video layout.
watch(isVideo, (v) => v === false && view.value === "video" && (view.value = "audiogram"), { immediate: true });

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3];
watch(editor.rate, (r) => media.value && (media.value.playbackRate = r));

function sync() {
  const el = media.value;
  if (!el) return;
  editor.currentMs.value = el.currentTime * 1000;
  if (stopAt !== null && editor.currentMs.value >= stopAt) {
    el.pause();
    stopAt = null;
  }
}

// Frame by frame while playing, so the subtitles and the timeline keep up with the words.
function loop() {
  sync();
  if (media.value && !media.value.paused) frame = requestAnimationFrame(loop);
}

onMounted(() => {
  editor.bindPlayer((ms, playUntil) => {
    const el = media.value;
    if (!el) return;
    el.currentTime = ms / 1000;
    editor.currentMs.value = ms;
    stopAt = playUntil ?? null;
    if (playUntil !== undefined) void el.play();
  });
  addEventListener("keydown", onKey);
});
onUnmounted(() => {
  cancelAnimationFrame(frame);
  cancelAnimationFrame(drawing);
  removeEventListener("keydown", onKey);
  if (cardUrl.value) URL.revokeObjectURL(cardUrl.value);
  void audio?.close();
});

/** The video's own shape, so its frame fits it exactly. */
const ratio = ref(16 / 9);
function loaded() {
  const el = media.value;
  if (!el) return;
  editor.playerDurationMs.value = el.duration * 1000;
  el.playbackRate = editor.rate.value;
  if (el instanceof HTMLVideoElement && el.videoWidth && el.videoHeight) ratio.value = el.videoWidth / el.videoHeight;
}

// MP4 and MKV don't tell the page their frame rate, so it is read off the frames as they play: the smallest gap between two.
let lastFrame: number | null = null;
function measure(_: number, meta: VideoFrameCallbackMetadata) {
  const el = media.value;
  if (!(el instanceof HTMLVideoElement)) return;
  if (lastFrame !== null && editor.rate.value === 1) {
    const gap = (meta.mediaTime - lastFrame) * 1000;
    if (gap > 8 && gap < 70 && gap < editor.frameMs.value - 0.5) editor.frameMs.value = gap;
  }
  lastFrame = meta.mediaTime;
  if (!el.paused) el.requestVideoFrameCallback(measure);
}

function onPlay() {
  playing.value = true;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(loop);
  const el = media.value;
  lastFrame = null;
  if (el instanceof HTMLVideoElement && "requestVideoFrameCallback" in el) el.requestVideoFrameCallback(measure);
}

function onSeeking() {
  // A seek by hand forgets any "play until".
  if (media.value && stopAt !== null && Math.abs(media.value.currentTime * 1000 - editor.currentMs.value) > 500) stopAt = null;
  sync();
}

function seekTo(ms: number) {
  const el = media.value;
  if (!el) return;
  const t = Math.min(Math.max(0, ms), editor.durationMs.value || Infinity);
  stopAt = null;
  el.currentTime = t / 1000;
  editor.currentMs.value = t;
}

const seekBy = (ms: number) => seekTo(editor.currentMs.value + ms);

/** Steps whole frames, pausing first, and lands on a frame boundary. */
function step(frames: number) {
  media.value?.pause();
  const f = editor.frameMs.value;
  seekTo((Math.round(editor.currentMs.value / f) + frames) * f + 1);
}

function changeSpeed(by: number) {
  const i = SPEEDS.indexOf(editor.rate.value);
  editor.rate.value = SPEEDS[Math.min(Math.max(0, (i < 0 ? 3 : i) + by), SPEEDS.length - 1)]!;
}

/** In a highlight's layout, play runs it from its start to its end. In the episode view it just plays. */
function toggle() {
  const el = media.value;
  if (!el) return;
  if (!el.paused) return el.pause();
  const h = target.value;
  if (view.value !== "episode" && h) {
    const from = layout.value ? Math.max(0, h.startMs - LEAD_IN_MS) : h.startMs;
    const to = layout.value ? h.endMs + LEAD_OUT_MS : h.endMs;
    if (editor.currentMs.value < from || editor.currentMs.value >= to - 150) el.currentTime = from / 1000;
    stopAt = to;
    if (layout.value === "audiogram") listen();
  }
  void el.play();
}

/** Plays the in-to-out stretch, as P does in the trimmer. */
function previewRange() {
  const r = editor.range.value;
  if (!r) return;
  if (layout.value === "audiogram") listen();
  editor.seek(r.startMs, r.endMs);
}

const range = computed(() => editor.range.value);

// The trimmer's keys, by physical key so Shift doesn't change them.
function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [contenteditable]")) return;
  const shift = e.shiftKey;
  const actions: Record<string, () => void> = {
    Space: toggle,
    KeyK: toggle,
    ArrowRight: () => (shift ? seekBy(100) : step(1)),
    ArrowLeft: () => (shift ? seekBy(-100) : step(-1)),
    Period: () => (shift ? changeSpeed(1) : seekBy(1000)),
    Comma: () => (shift ? changeSpeed(-1) : seekBy(-1000)),
    KeyL: () => seekBy(shift ? 15_000 : 5_000),
    KeyJ: () => seekBy(shift ? -15_000 : -5_000),
    KeyI: () => (shift ? range.value && seekTo(range.value.startMs) : void editor.setIn(editor.currentMs.value)),
    KeyO: () => (shift ? range.value && seekTo(range.value.endMs) : void editor.setOut(editor.currentMs.value)),
    KeyP: previewRange,
  };
  const run = actions[e.code];
  if (!run) return;
  // Space on a focused button would click it as well.
  if (e.code === "Space" && t.closest("button")) (t as HTMLButtonElement).blur();
  e.preventDefault();
  run();
}

// The audiogram's waveform needs the sound itself. The page's audio is wired through an analyser on first play
// in that layout (a browser only allows it after a click), and from then on it plays through that.
let audio: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
function listen() {
  if (audio || !media.value) return;
  audio = new AudioContext();
  const source = audio.createMediaElementSource(media.value);
  analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  source.connect(audio.destination);
}

// Drawn at half size: the same layout, a quarter of the pixels.
const SCALE = 0.5;
const samples = new Uint8Array(2048);
let drawing = 0;
function draw() {
  const el = media.value;
  const ctx = canvas.value?.getContext("2d");
  if (el && ctx && spec.value) {
    const now = editor.currentMs.value;
    const from = Math.max(0, spec.value.startMs - LEAD_IN_MS);
    const to = spec.value.endMs + LEAD_OUT_MS;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    drawClipFrame(ctx, spec.value, el, captionAt(captions.value, now)?.text ?? "", analyser, samples, (now - from) / (to - from));
  }
  drawing = requestAnimationFrame(draw);
}

watch(
  [layout, canvas],
  async ([l]) => {
    cancelAnimationFrame(drawing);
    if (!l) return;
    await fontsReady();
    await nextTick();
    drawing = requestAnimationFrame(draw);
  },
  { immediate: true },
);

// Opening a highlight in one of its layouts puts the playhead at its start, ready to play.
watch(
  () => [target.value?.id, view.value] as const,
  ([id, v], old) => {
    const h = target.value;
    if (!h || v === "episode" || !id || (old && old[0] === id && old[1] === v)) return;
    if (editor.currentMs.value < h.startMs || editor.currentMs.value >= h.endMs) editor.seek(h.startMs);
  },
);

watch(
  () => (view.value === "card" && target.value ? [target.value.text, target.value.background ?? target.value.colour, editor.credit(target.value)].join("|") : null),
  async (key) => {
    if (!key || !target.value) return;
    const url = URL.createObjectURL(await editor.card(target.value));
    if (cardUrl.value) URL.revokeObjectURL(cardUrl.value);
    cardUrl.value = url;
  },
  { immediate: true },
);

/** m:ss and the frame within the second, so a frame step shows. */
const timecode = (ms: number) => `${time(ms)}.${String(Math.floor((ms % 1000) / editor.frameMs.value)).padStart(2, "0")}`;
const fps = computed(() => Math.round(1000 / editor.frameMs.value));
</script>

<template>
  <div class="player">
    <div class="stage" :class="`view-${view}`" @click.self="toggle">
      <div v-if="isVideo" class="frame" :class="{ hidden: view !== 'episode' }" :style="{ '--ratio': ratio }">
        <video
          ref="media"
          :src="editor.src"
          preload="auto"
          playsinline
          @click="toggle"
          @loadedmetadata="loaded"
          @play="onPlay"
          @pause="playing = false"
          @seeking="onSeeking"
          @timeupdate="sync"
        />
        <p v-if="view === 'episode' && caption" class="overlay">{{ caption }}</p>
      </div>
      <audio
        v-else
        ref="media"
        :src="editor.src"
        preload="auto"
        @loadedmetadata="loaded"
        @play="onPlay"
        @pause="playing = false"
        @seeking="onSeeking"
        @timeupdate="sync"
      />

      <template v-if="view === 'episode'">
        <div v-if="!isVideo" class="audio-stage" @click="toggle">
          <p class="audio-caption">{{ caption || (editor.words.value.length ? "" : "Subtitles appear here once the episode is transcribed.") }}</p>
        </div>
      </template>

      <template v-else-if="target">
        <canvas v-if="layout" ref="canvas" class="clip" width="540" height="960" @click="toggle" />
        <img v-else-if="cardUrl" class="card" :src="cardUrl" alt="The quote card for this highlight" @click="toggle" />
      </template>
      <div v-else class="empty">
        <p>Pick a highlight to see it as a {{ view }}.</p>
        <p class="muted small">Select one in the list or on the timeline, drag across the timeline, or press I and O to set a new stretch.</p>
      </div>
    </div>

    <div class="views-row">
      <div class="views" role="tablist" aria-label="Layout">
        <button
          v-for="v in VIEWS"
          :key="v.id"
          role="tab"
          :title="v.hint"
          :aria-selected="view === v.id"
          :class="{ on: view === v.id }"
          @click="view = v.id"
        >
          {{ v.label }}
        </button>
      </div>
      <span v-if="view !== 'episode' && target" class="small muted range">
        {{ target.id ? "Highlight" : "New stretch" }}
        <span class="mono">{{ time(target.startMs) }}–{{ time(target.endMs) }} · {{ seconds(target.endMs - target.startMs) }}</span>
      </span>
      <span class="spacer" />
      <label v-if="view === 'episode'" class="toggle small muted"><input v-model="showSubtitles" type="checkbox" /> Subtitles</label>
    </div>

    <div class="transport">
      <div class="group">
        <button class="icon" title="Go to the in point (Shift+I)" :disabled="!range" @click="range && seekTo(range.startMs)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3v10M13 3.5 6 8l7 4.5z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" /></svg>
        </button>
        <button class="icon" title="Back one frame (←)" @click="step(-1)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 3.5 5 8l5.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <button class="play" :aria-label="playing ? 'Pause' : 'Play'" :title="playing ? 'Pause (Space or K)' : 'Play (Space or K)'" @click="toggle">
          <svg v-if="!playing" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z" fill="currentColor" /></svg>
          <svg v-else viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" /><rect x="9.5" y="2.5" width="3" height="11" rx="1" fill="currentColor" /></svg>
        </button>
        <button class="icon" title="Forward one frame (→)" @click="step(1)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.5 11 8l-5.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <button class="icon" title="Go to the out point (Shift+O)" :disabled="!range" @click="range && seekTo(range.endMs)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 3v10M3 3.5 10 8l-7 4.5z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" /></svg>
        </button>
      </div>

      <span class="mono small clock" :title="`${fps} frames a second`">{{ timecode(editor.currentMs.value) }} <span class="muted">/ {{ time(editor.durationMs.value) }}</span></span>

      <label class="speed small muted" title="Speed (Shift+, and Shift+.)">
        <select v-model.number="editor.rate.value">
          <option v-for="s in SPEEDS" :key="s" :value="s">{{ s }}×</option>
        </select>
      </label>

      <span class="spacer" />

      <div class="group marks">
        <button class="small" title="Set the in point at the playhead (I)" @click="editor.setIn(editor.currentMs.value)">Set in <kbd>I</kbd></button>
        <button class="small" title="Set the out point at the playhead (O)" @click="editor.setOut(editor.currentMs.value)">Set out <kbd>O</kbd></button>
        <button class="small" title="Play from the in point to the out point (P)" :disabled="!range" @click="previewRange">Preview <kbd>P</kbd></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.player {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  flex: 1;
}

.stage {
  position: relative;
  flex: 1;
  min-height: 240px;
  border-radius: var(--radius-panel);
  border: 1px solid var(--line);
  overflow: hidden;
  background: var(--deep);
  display: grid;
  place-items: center;
  cursor: pointer;
  container-type: size;
}

/* The video at its own shape, centred, as big as the stage allows with a margin round it. */
.frame {
  position: relative;
  aspect-ratio: var(--ratio);
  width: min(100cqw - 36px, (100cqh - 36px) * var(--ratio));
  border-radius: var(--radius-panel);
  overflow: hidden;
  background: var(--deep);
  box-shadow: 0 24px 60px -20px rgba(0, 0, 0, 0.9);
}

.frame video {
  display: block;
  width: 100%;
  height: 100%;
}

/* Still playing and decoding, so the clip preview can draw from it, just out of sight. */
.frame.hidden {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.overlay {
  position: absolute;
  left: 50%;
  bottom: 6%;
  transform: translateX(-50%);
  max-width: 86%;
  margin: 0;
  padding: 6px 12px;
  border-radius: var(--radius-button);
  background: color-mix(in srgb, var(--deep) 82%, transparent);
  color: var(--white);
  font-size: clamp(15px, 2vw, 24px);
  font-weight: var(--weight-strong);
  text-align: center;
  pointer-events: none;
}

.audio-stage {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 32px;
  background: var(--deep);
}

.audio-caption {
  margin: 0;
  color: var(--white);
  font-family: var(--font);
  font-weight: var(--weight-display);
  letter-spacing: var(--tracking-display);
  font-size: clamp(24px, 3.4vw, 40px);
  line-height: 1.18;
  text-align: center;
  max-width: 24ch;
}

/* The clip and the card keep their own shapes, as big as the stage allows. */
.clip,
.card {
  position: absolute;
  top: 16px;
  left: 50%;
  translate: -50%;
  height: calc(100% - 32px);
  width: auto;
  border-radius: var(--radius-panel);
  box-shadow: 0 24px 60px -20px rgba(0, 0, 0, 0.9);
}

.clip {
  aspect-ratio: 9 / 16;
}

.card {
  aspect-ratio: 1;
}

.empty {
  position: relative;
  text-align: center;
  max-width: 320px;
  cursor: default;
}

.empty p {
  margin: 0 0 8px;
}

.views-row,
.transport {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.group {
  display: flex;
  align-items: center;
  gap: 4px;
}

.icon {
  width: 32px;
  height: 32px;
  padding: 0;
  display: grid;
  place-items: center;
  border-color: transparent;
  color: var(--muted);
}

.icon:hover:not(:disabled) {
  color: var(--ink);
  border-color: transparent;
}

.icon svg {
  width: 15px;
  height: 15px;
}

.play {
  width: 40px;
  height: 40px;
  padding: 0;
  display: grid;
  place-items: center;
  background: var(--ice);
  border-color: var(--ice);
  color: var(--night);
}

.play:hover:not(:disabled) {
  background: var(--white);
  border-color: var(--white);
}

.play svg {
  width: 15px;
  height: 15px;
}

.clock {
  min-width: 112px;
}

.speed select {
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-button);
  padding: 4px 8px;
  font-size: 12px;
  color: var(--ink);
}

kbd {
  margin-left: 4px;
  padding: 0 4px;
  border-radius: 4px;
  border: 1px solid var(--line);
  font-family: inherit;
  font-size: 10px;
  color: var(--muted);
}

.range {
  padding-left: 12px;
  border-left: 1px solid var(--line);
}

.toggle {
  display: flex;
  align-items: center;
  gap: 8px;
}

.views {
  display: flex;
  padding: 3px;
  border-radius: var(--radius-button);
  background: var(--panel);
  border: 1px solid var(--line);
}

.views button {
  border: none;
  border-radius: 6px;
  padding: 6px 12px;
  font-size: 13px;
  color: var(--muted);
  font-weight: var(--weight-text);
}

.views button:hover:not(:disabled) {
  color: var(--ink);
  background: var(--soft);
}

.views button.on {
  background: var(--ice);
  color: var(--night);
  font-weight: var(--weight-strong);
}

.views button.on:hover {
  background: var(--ice);
  color: var(--night);
}
</style>

<script setup lang="ts">
// Two levels, as in the studio's trimmer. The overview always shows the whole episode, with a window that can be dragged
// to pan or stretched by its edges to zoom. The lane below shows that window: a ruler to scrub on, chapters, words when
// there's room, and the highlights. It opens showing the whole episode.
import type { Highlight } from "@day39/core";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { MIN_RANGE_MS, useEditor } from "../lib/editor.ts";
import { seconds, time } from "../lib/format.ts";

const editor = useEditor();
const lane = ref<HTMLElement | null>(null);
const overview = ref<HTMLElement | null>(null);

/** The narrowest the lane zooms to. */
const MIN_SPAN = 2000;
/** An edge within this many pixels of a word's start or end snaps to it. */
const SNAP_PX = 8;

const duration = computed(() => Math.max(editor.durationMs.value, 1));
const viewStart = ref(0);
const viewSpan = ref(0);
const span = computed(() => (viewSpan.value > 0 ? Math.min(viewSpan.value, duration.value) : duration.value));
const viewEnd = computed(() => viewStart.value + span.value);
const zoomed = computed(() => span.value < duration.value - 1);

const clampStart = (ms: number, s = span.value) => Math.min(Math.max(0, ms), Math.max(0, duration.value - s));
function setView(start: number, s: number) {
  const next = Math.min(Math.max(MIN_SPAN, s), duration.value);
  viewSpan.value = next;
  viewStart.value = clampStart(start, next);
}

const pct = (ms: number) => `${(ms / duration.value) * 100}%`;
const vx = (ms: number) => `${((ms - viewStart.value) / span.value) * 100}%`;
const vw = (from: number, to: number) => `${((to - from) / span.value) * 100}%`;

const laneWidth = ref(800);
const resize = new ResizeObserver(([entry]) => entry && (laneWidth.value = entry.contentRect.width));
watch(lane, (el, old) => {
  if (old) resize.unobserve(old);
  if (el) resize.observe(el);
});
const pxPerMs = computed(() => laneWidth.value / span.value);

/** A highlight or the new stretch being retimed: its edges move here until the drag ends. */
const draft = ref<{ id: string | null; startMs: number; endMs: number } | null>(null);
/** A stretch being dragged out on empty lane. */
const sweep = ref<{ from: number; to: number } | null>(null);
const scrubbing = ref(false);

// The ruler's ticks: the smallest step that leaves room for a label.
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].map((s) => s * 1000);
const ticks = computed(() => {
  const step = STEPS.find((s) => s * pxPerMs.value >= 72) ?? STEPS.at(-1)!;
  const out: number[] = [];
  for (let t = Math.ceil(viewStart.value / step) * step; t <= viewEnd.value; t += step) out.push(t);
  return out;
});

/** The words in view that fit without overlapping: when zoomed out, only some of them, or none. */
const visibleWords = computed(() => {
  const shown: { text: string; start: number }[] = [];
  if (pxPerMs.value * 1000 < 18) return shown;
  let free = -Infinity;
  for (const w of editor.words.value) {
    if (w.end <= viewStart.value) continue;
    if (w.start >= viewEnd.value) break;
    const x = (w.start - viewStart.value) * pxPerMs.value;
    if (x < free) continue;
    shown.push(w);
    free = x + w.text.length * 6.2 + 6;
  }
  return shown;
});
const inView = (a: number, b: number) => b > viewStart.value && a < viewEnd.value;
const visibleHighlights = computed(() => editor.highlights.value.filter((h) => inView(h.startMs, h.endMs)));
const visibleChapters = computed(() => editor.chapters.value.filter((c) => inView(c.startMs, c.endMs)));

// Opening the whole episode once its length is known.
watch(duration, () => viewSpan.value === 0 || setView(viewStart.value, viewSpan.value));

// The lane keeps the playhead in view while it plays, and brings a highlight into view when it's chosen.
watch(editor.currentMs, (ms) => {
  if (draft.value || sweep.value || scrubbing.value || !zoomed.value) return;
  if (ms < viewStart.value || ms > viewEnd.value) viewStart.value = clampStart(ms - span.value * 0.1);
});
watch(
  () => editor.selected.value?.id,
  () => {
    const h = editor.selected.value;
    if (!h || (h.startMs >= viewStart.value && h.endMs <= viewEnd.value)) return;
    const s = Math.max(span.value, h.endMs - h.startMs + 2000);
    setView((h.startMs + h.endMs) / 2 - s / 2, s);
  },
);

// Zooming by button or key centres on the playhead, as the trimmer does.
function zoomBy(factor: number) {
  const s = span.value * factor;
  const at = editor.currentMs.value;
  const anchor = at >= viewStart.value && at <= viewEnd.value ? at : viewStart.value + span.value / 2;
  const frac = (anchor - viewStart.value) / span.value;
  setView(anchor - frac * s, s);
}
const fit = () => setView(0, duration.value);
function zoomToRange() {
  const r = editor.range.value;
  if (!r) return;
  setView(r.startMs - 1000, r.endMs - r.startMs + 2000);
}

function onKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select, [contenteditable]")) return;
  if (e.code === "Equal") e.shiftKey ? zoomToRange() : zoomBy(0.5);
  else if (e.code === "Minus") zoomBy(2);
  else if (e.code === "Digit0") fit();
  else return;
  e.preventDefault();
}
onMounted(() => addEventListener("keydown", onKey));
onUnmounted(() => {
  removeEventListener("keydown", onKey);
  resize.disconnect();
});

/** Ctrl or ⌘ with the wheel, or a pinch, zooms round the pointer. Otherwise the wheel pans. */
function onWheel(e: WheelEvent) {
  const el = lane.value;
  if (!el) return;
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const r = el.getBoundingClientRect();
    const frac = (e.clientX - r.left) / r.width;
    const anchor = viewStart.value + frac * span.value;
    const s = span.value * Math.exp(e.deltaY * 0.01);
    setView(anchor - frac * s, s);
    return;
  }
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  viewStart.value = clampStart(viewStart.value + d / pxPerMs.value);
}

const laneMs = (e: PointerEvent) => {
  const r = lane.value!.getBoundingClientRect();
  return viewStart.value + ((e.clientX - r.left) / r.width) * span.value;
};

/** Snaps to the nearest word edge when one is close on screen, otherwise to the nearest frame. */
function snap(ms: number, edge: "start" | "end"): number {
  const words = editor.words.value;
  const f = editor.frameMs.value;
  const free = Math.round(Math.round(ms / f) * f);
  if (!words.length) return free;
  let lo = 0;
  let hi = words.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid]![edge] < ms) lo = mid + 1;
    else hi = mid;
  }
  const candidates = [words[Math.max(0, lo - 1)]![edge], words[lo]![edge]];
  const best = candidates.reduce((a, b) => (Math.abs(a - ms) <= Math.abs(b - ms) ? a : b));
  return Math.abs(best - ms) * pxPerMs.value <= SNAP_PX ? best : free;
}

/** Starts a drag on the lane: `move` gets the time under the pointer, `done` runs when it's let go. */
function drag(e: PointerEvent, move: (ms: number) => void, done: () => void) {
  const el = lane.value!;
  el.setPointerCapture(e.pointerId);
  const onMove = (ev: PointerEvent) => move(laneMs(ev));
  const onUp = () => {
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointercancel", onUp);
    done();
  };
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp, { once: true });
  el.addEventListener("pointercancel", onUp, { once: true });
}

function dragEdge(e: PointerEvent, item: { id: string | null; startMs: number; endMs: number }, edge: "start" | "end") {
  e.stopPropagation();
  draft.value = { id: item.id, startMs: item.startMs, endMs: item.endMs };
  drag(
    e,
    (at) => {
      const d = draft.value;
      if (!d) return;
      const ms = Math.min(Math.max(0, snap(at, edge)), duration.value);
      if (edge === "start") d.startMs = Math.min(ms, d.endMs - MIN_RANGE_MS);
      else d.endMs = Math.max(ms, d.startMs + MIN_RANGE_MS);
      editor.seek(edge === "start" ? d.startMs : d.endMs);
    },
    async () => {
      const d = draft.value;
      draft.value = null;
      if (!d || (d.startMs === item.startMs && d.endMs === item.endMs)) return;
      const h = d.id ? editor.highlights.value.find((x) => x.id === d.id) : null;
      if (h) await editor.editHighlight(h, { startMs: d.startMs, endMs: d.endMs });
      else editor.pending.value = { startMs: d.startMs, endMs: d.endMs };
    },
  );
}

function laneDown(e: PointerEvent) {
  const from = laneMs(e);
  sweep.value = { from, to: from };
  drag(
    e,
    (at) => sweep.value && (sweep.value.to = at),
    () => {
      const s = sweep.value;
      sweep.value = null;
      if (!s) return;
      const [a, b] = s.from < s.to ? [s.from, s.to] : [s.to, s.from];
      if ((b - a) * pxPerMs.value < 6) {
        editor.select(null);
        editor.seek(Math.max(0, a));
        return;
      }
      const startMs = Math.max(0, snap(a, "start"));
      const endMs = Math.max(snap(b, "end"), startMs + MIN_RANGE_MS);
      editor.selectedId.value = null;
      editor.pending.value = { startMs, endMs };
    },
  );
}

/** The ruler scrubs: press and drag to move the playhead. */
function rulerDown(e: PointerEvent) {
  e.stopPropagation();
  scrubbing.value = true;
  editor.seek(Math.max(0, laneMs(e)));
  drag(
    e,
    (at) => editor.seek(Math.min(Math.max(0, at), duration.value)),
    () => (scrubbing.value = false),
  );
}

/** The overview: drag the window to pan, its edges to zoom, or press anywhere else to jump there. */
function overviewDown(e: PointerEvent, part: "track" | "window" | "left" | "right") {
  e.stopPropagation();
  const el = overview.value!;
  const r = el.getBoundingClientRect();
  const at = (ev: PointerEvent) => ((ev.clientX - r.left) / r.width) * duration.value;
  if (part === "track") {
    editor.seek(Math.max(0, at(e)));
    if (zoomed.value) viewStart.value = clampStart(at(e) - span.value / 2);
    return;
  }
  el.setPointerCapture(e.pointerId);
  const grab = at(e);
  const start0 = viewStart.value;
  const end0 = viewEnd.value;
  const move = (ev: PointerEvent) => {
    const d = at(ev) - grab;
    if (part === "window") viewStart.value = clampStart(start0 + d);
    else if (part === "left") setView(Math.min(start0 + d, end0 - MIN_SPAN), end0 - Math.min(start0 + d, end0 - MIN_SPAN));
    else setView(start0, Math.max(end0 + d, start0 + MIN_SPAN) - start0);
  };
  const up = () => el.removeEventListener("pointermove", move);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up, { once: true });
}

const shown = (h: Highlight) => (draft.value?.id === h.id ? draft.value : h);
const pending = editor.pending;
const pendingShown = computed(() => (draft.value && draft.value.id === null ? draft.value : pending.value));

function addAtPlayhead() {
  // From the start of the sentence under the playhead, for about 15 seconds, snapped to words.
  const startMs = snap(editor.currentMs.value, "start");
  editor.select(null);
  editor.pending.value = { startMs, endMs: Math.min(snap(startMs + 15_000, "end"), duration.value) };
  if (zoomed.value) viewStart.value = clampStart(startMs - span.value * 0.2);
}
</script>

<template>
  <div class="timeline">
    <div ref="overview" class="overview" @pointerdown="overviewDown($event, 'track')">
      <div class="chapters">
        <div
          v-for="(c, i) in editor.chapters.value"
          :key="c.id"
          class="chapter"
          :class="{ odd: i % 2 }"
          :style="{ left: pct(c.startMs), width: pct(c.endMs - c.startMs) }"
          :title="`${time(c.startMs)} ${c.title}`"
        />
      </div>
      <div class="marks">
        <div
          v-for="h in editor.highlights.value"
          :key="h.id"
          class="mark"
          :class="{ selected: h.id === editor.selectedId.value }"
          :style="{ left: pct(h.startMs), width: `max(3px, ${pct(h.endMs - h.startMs)})` }"
          :title="h.text"
        />
      </div>
      <div v-if="zoomed" class="window" :style="{ left: pct(viewStart), width: pct(span) }" @pointerdown="overviewDown($event, 'window')">
        <span class="grip left" title="Drag to zoom" @pointerdown="overviewDown($event, 'left')" />
        <span class="grip right" title="Drag to zoom" @pointerdown="overviewDown($event, 'right')" />
      </div>
      <div class="playhead" :style="{ left: pct(editor.currentMs.value) }" />
    </div>

    <div class="zoom-bar row small">
      <span class="mono muted">{{ time(viewStart) }} – {{ time(viewEnd) }}</span>
      <span class="spacer" />
      <div class="zoom">
        <button class="quiet" title="Zoom out (−)" :disabled="!zoomed" @click="zoomBy(2)">−</button>
        <button class="quiet" title="Zoom in (=)" :disabled="span <= MIN_SPAN" @click="zoomBy(0.5)">+</button>
        <button class="quiet" title="The whole episode (0)" :disabled="!zoomed" @click="fit">Whole episode</button>
        <button class="quiet" title="Zoom to the selection (Shift+=)" :disabled="!editor.range.value" @click="zoomToRange">Selection</button>
      </div>
      <button class="small" @click="addAtPlayhead">New highlight at playhead</button>
    </div>

    <div ref="lane" class="lane" @pointerdown="laneDown" @wheel="onWheel">
      <div class="ruler" @pointerdown="rulerDown">
        <span v-for="t in ticks" :key="t" class="tick" :style="{ left: vx(t) }">{{ time(t) }}</span>
      </div>
      <div class="lane-chapters">
        <div
          v-for="(c, i) in visibleChapters"
          :key="c.id"
          class="lane-chapter"
          :class="{ odd: i % 2 }"
          :style="{ left: vx(Math.max(c.startMs, viewStart)), width: vw(Math.max(c.startMs, viewStart), Math.min(c.endMs, viewEnd)) }"
        >
          <span>{{ c.title }}</span>
        </div>
      </div>
      <span v-for="(w, i) in visibleWords" :key="i" class="word" :style="{ left: vx(w.start) }">{{ w.text }}</span>
      <div
        v-for="h in visibleHighlights"
        :key="h.id"
        class="span"
        :class="{ selected: h.id === editor.selectedId.value }"
        :style="{ left: vx(shown(h).startMs), width: vw(shown(h).startMs, shown(h).endMs) }"
        :title="h.text"
        @pointerdown.stop="editor.select(h.id)"
      >
        <template v-if="h.id === editor.selectedId.value">
          <span class="handle start" title="Drag to change the in point" @pointerdown="dragEdge($event, h, 'start')" />
          <span class="handle end" title="Drag to change the out point" @pointerdown="dragEdge($event, h, 'end')" />
          <span class="len small mono">{{ seconds(shown(h).endMs - shown(h).startMs) }}</span>
        </template>
      </div>
      <div v-if="pendingShown" class="span pending" :style="{ left: vx(pendingShown.startMs), width: vw(pendingShown.startMs, pendingShown.endMs) }" @pointerdown.stop>
        <span class="handle start" title="Drag to change the in point" @pointerdown="dragEdge($event, { id: null, ...pendingShown }, 'start')" />
        <span class="handle end" title="Drag to change the out point" @pointerdown="dragEdge($event, { id: null, ...pendingShown }, 'end')" />
        <span class="len small mono">{{ seconds(pendingShown.endMs - pendingShown.startMs) }}</span>
      </div>
      <div
        v-if="sweep"
        class="span pending"
        :style="{ left: vx(Math.min(sweep.from, sweep.to)), width: vw(Math.min(sweep.from, sweep.to), Math.max(sweep.from, sweep.to)) }"
      />
      <div class="playhead lollipop" :style="{ left: vx(editor.currentMs.value) }" />
    </div>

    <div v-if="pending" class="pending-bar row small">
      <span>New highlight <span class="mono">{{ time(pending.startMs) }} – {{ time(pending.endMs) }}</span> · {{ seconds(pending.endMs - pending.startMs) }}</span>
      <span class="spacer" />
      <button class="quiet" @click="editor.seek(pending.startMs, pending.endMs)">Play</button>
      <button class="quiet" @click="pending = null">Cancel</button>
      <button class="primary" @click="editor.addHighlight(pending.startMs, pending.endMs)">Make highlight</button>
    </div>
    <p v-else class="hint small muted">
      Drag across the lane for a new highlight, or set in and out with I and O. Scrub on the ruler. ⌘ or Ctrl with the wheel zooms, the wheel pans.
    </p>
  </div>
</template>

<style scoped>
.timeline {
  display: grid;
  gap: 8px;
  user-select: none;
  flex: none;
}

.overview {
  position: relative;
  height: 32px;
  border-radius: var(--radius-button);
  background: var(--deep);
  border: 1px solid var(--line);
  overflow: hidden;
  cursor: pointer;
  touch-action: none;
}

.chapters,
.marks {
  position: absolute;
  left: 0;
  right: 0;
}

.chapters {
  top: 0;
  bottom: 0;
}

.chapter {
  position: absolute;
  top: 0;
  bottom: 0;
  background: transparent;
  border-right: 1px solid var(--line);
}

.chapter.odd {
  background: color-mix(in srgb, var(--ice) 4%, transparent);
}

.marks {
  top: 10px;
  height: 12px;
}

.mark {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 2px;
  background: color-mix(in srgb, var(--ice) 45%, transparent);
}

.mark.selected {
  background: var(--ice);
  outline: 1px solid var(--white);
  outline-offset: 1px;
}

.window {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--soft);
  border: var(--outline) solid var(--ice);
  border-radius: 6px;
  cursor: grab;
}

.window:active {
  cursor: grabbing;
}

.grip {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 10px;
  cursor: ew-resize;
}

.grip.left {
  left: -5px;
}

.grip.right {
  right: -5px;
}

.playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1.5px;
  margin-left: -0.75px;
  background: var(--ice);
  pointer-events: none;
}

.lollipop {
  width: 2px;
  margin-left: -1px;
  border-radius: 2px;
  background: var(--light);
  box-shadow:
    0 0 10px color-mix(in srgb, var(--light) 70%, transparent),
    0 0 28px color-mix(in srgb, var(--light) 45%, transparent);
}

.zoom-bar {
  gap: 8px;
  flex-wrap: wrap;
}

.zoom {
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: var(--radius-button);
  background: var(--panel);
  border: 1px solid var(--line);
}

.zoom button {
  padding: 4px 10px;
}

.lane {
  position: relative;
  height: 112px;
  border-radius: var(--radius-panel);
  background: var(--deep);
  border: 1px solid var(--line);
  overflow: hidden;
  cursor: crosshair;
  touch-action: none;
}

.ruler {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 24px;
  border-bottom: 1px solid var(--line);
  cursor: ew-resize;
  background: var(--panel);
}

.tick {
  position: absolute;
  top: 0;
  bottom: 0;
  padding: 4px 0 0 6px;
  border-left: 1px solid var(--line);
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  pointer-events: none;
}

.lane-chapters {
  position: absolute;
  top: 24px;
  left: 0;
  right: 0;
  height: 20px;
  pointer-events: none;
}

.lane-chapter {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px solid var(--line-strong);
  background: color-mix(in srgb, var(--ice) 2%, transparent);
  overflow: hidden;
}

.lane-chapter.odd {
  background: color-mix(in srgb, var(--ice) 5%, transparent);
}

.lane-chapter span {
  display: block;
  padding: 2px 6px;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--muted);
}

.word {
  position: absolute;
  top: 46px;
  font-size: 11px;
  color: var(--muted);
  opacity: 0.72;
  white-space: nowrap;
  pointer-events: none;
}

.span {
  position: absolute;
  top: 64px;
  bottom: 8px;
  border-radius: 4px;
  background: var(--soft);
  border: 1px solid color-mix(in srgb, var(--ice) 45%, transparent);
  border-left: 2px solid var(--ice);
  border-right: 2px solid var(--ice);
  cursor: pointer;
}

.span.selected {
  background: color-mix(in srgb, var(--ice) 20%, transparent);
  border: var(--outline) solid var(--ice);
}

.span.pending {
  background: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--ice) 6%, transparent) 0 6px,
    color-mix(in srgb, var(--ice) 16%, transparent) 6px 12px
  );
  border: 1px dashed var(--ice);
  cursor: default;
}

.handle {
  position: absolute;
  top: -3px;
  bottom: -3px;
  width: 8px;
  cursor: ew-resize;
  background: var(--ice);
}

.handle.start {
  left: -4px;
  border-radius: 4px 0 0 4px;
}

.handle.end {
  right: -4px;
  border-radius: 0 4px 4px 0;
}

.len {
  position: absolute;
  right: 8px;
  bottom: 3px;
  color: var(--ink);
  pointer-events: none;
}

.pending-bar {
  padding: 8px 12px;
  background: var(--panel);
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-button);
  flex-wrap: wrap;
}

.hint {
  margin: 0;
}
</style>

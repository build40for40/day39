<script setup lang="ts">
import type { Highlight } from "@day39/core";
import { computed, onUnmounted, ref, watch } from "vue";
import { useEditor } from "../lib/editor.ts";
import { seconds, time } from "../lib/format.ts";
import { colourOf } from "../lib/render.ts";

const editor = useEditor();
const ZOOMS = [20_000, 45_000, 120_000];
const zoom = ref(ZOOMS[1]!);
const windowStart = ref(0);
const lane = ref<HTMLElement | null>(null);
const overview = ref<HTMLElement | null>(null);

const duration = computed(() => Math.max(editor.durationMs.value, 1));
const pct = (ms: number) => `${(ms / duration.value) * 100}%`;
const wpct = (ms: number) => `${((ms - windowStart.value) / zoom.value) * 100}%`;
const wwidth = (from: number, to: number) => `${((to - from) / zoom.value) * 100}%`;
const windowEnd = computed(() => windowStart.value + zoom.value);
const clampStart = (ms: number) => Math.min(Math.max(0, ms), Math.max(0, duration.value - zoom.value));

/** A highlight being retimed: its edges move here until the drag ends and the change is saved. */
const draft = ref<{ id: string; startMs: number; endMs: number } | null>(null);
/** A stretch being dragged out on empty lane. */
const sweep = ref<{ from: number; to: number } | null>(null);

const laneWidth = ref(600);
const resize = new ResizeObserver(([entry]) => entry && (laneWidth.value = entry.contentRect.width));
watch(lane, (el, old) => {
  if (old) resize.unobserve(old);
  if (el) resize.observe(el);
});
onUnmounted(() => resize.disconnect());

/** The words in the window that fit without overlapping: at wide zooms, only some of them. */
const visibleWords = computed(() => {
  const shown: { text: string; start: number }[] = [];
  let free = -Infinity;
  for (const w of editor.words.value) {
    if (w.end <= windowStart.value) continue;
    if (w.start >= windowEnd.value) break;
    const x = ((w.start - windowStart.value) / zoom.value) * laneWidth.value;
    if (x < free) continue;
    shown.push(w);
    free = x + w.text.length * 6.2 + 6;
  }
  return shown;
});
const visibleHighlights = computed(() => editor.highlights.value.filter((h) => h.endMs > windowStart.value && h.startMs < windowEnd.value));

// The zoomed lane follows the selected highlight, and otherwise pages along with the playhead.
watch(
  () => editor.selected.value?.id,
  () => {
    const h = editor.selected.value;
    if (h) windowStart.value = clampStart((h.startMs + h.endMs) / 2 - zoom.value / 2);
  },
);
watch(editor.currentMs, (ms) => {
  if (draft.value || sweep.value) return;
  if (ms < windowStart.value || ms > windowEnd.value) windowStart.value = clampStart(ms - zoom.value * 0.1);
});
watch(zoom, (z, old) => (windowStart.value = clampStart(windowStart.value + old / 2 - z / 2)));

function nearest(ms: number, edge: "start" | "end"): number {
  const words = editor.words.value;
  if (!words.length) return Math.round(ms);
  let lo = 0;
  let hi = words.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid]![edge] < ms) lo = mid + 1;
    else hi = mid;
  }
  const a = words[Math.max(0, lo - 1)]![edge];
  const b = words[lo]![edge];
  return Math.abs(a - ms) <= Math.abs(b - ms) ? a : b;
}

function msAt(e: PointerEvent, el: HTMLElement, from: number, span: number) {
  const r = el.getBoundingClientRect();
  return from + ((e.clientX - r.left) / r.width) * span;
}

function overviewDown(e: PointerEvent) {
  if (!overview.value) return;
  editor.seek(Math.max(0, msAt(e, overview.value, 0, duration.value)));
}

function dragEdge(e: PointerEvent, h: Highlight, edge: "start" | "end") {
  e.stopPropagation();
  const el = lane.value!;
  el.setPointerCapture(e.pointerId);
  draft.value = { id: h.id, startMs: h.startMs, endMs: h.endMs };
  const move = (ev: PointerEvent) => {
    if (!draft.value) return;
    const ms = nearest(msAt(ev, el, windowStart.value, zoom.value), edge);
    if (edge === "start") draft.value.startMs = Math.min(ms, draft.value.endMs - 500);
    else draft.value.endMs = Math.max(ms, draft.value.startMs + 500);
  };
  const up = async () => {
    el.removeEventListener("pointermove", move);
    const d = draft.value;
    if (d && (d.startMs !== h.startMs || d.endMs !== h.endMs)) await editor.editHighlight(h, { startMs: d.startMs, endMs: d.endMs });
    draft.value = null;
  };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up, { once: true });
}

function laneDown(e: PointerEvent) {
  const el = lane.value!;
  el.setPointerCapture(e.pointerId);
  const from = msAt(e, el, windowStart.value, zoom.value);
  sweep.value = { from, to: from };
  const move = (ev: PointerEvent) => sweep.value && (sweep.value.to = msAt(ev, el, windowStart.value, zoom.value));
  const up = () => {
    el.removeEventListener("pointermove", move);
    const s = sweep.value;
    sweep.value = null;
    if (!s) return;
    const [a, b] = s.from < s.to ? [s.from, s.to] : [s.to, s.from];
    if (b - a < 600) {
      editor.select(null);
      editor.seek(Math.max(0, a));
      return;
    }
    const startMs = nearest(a, "start");
    const endMs = Math.max(nearest(b, "end"), startMs + 500);
    editor.selectedId.value = null;
    editor.pending.value = { startMs, endMs };
  };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up, { once: true });
}

const span = (h: Highlight) => (draft.value?.id === h.id ? draft.value : h);

function addAtPlayhead() {
  // From the start of the sentence under the playhead, for about 15 seconds, snapped to words.
  const startMs = nearest(editor.currentMs.value, "start");
  editor.select(null);
  editor.pending.value = { startMs, endMs: nearest(startMs + 15_000, "end") };
  windowStart.value = clampStart(startMs - zoom.value * 0.2);
}

const pending = editor.pending;
</script>

<template>
  <div class="timeline">
    <div ref="overview" class="overview" @pointerdown="overviewDown">
      <div class="chapters">
        <div
          v-for="(c, i) in editor.chapters.value"
          :key="c.id"
          class="chapter"
          :class="{ odd: i % 2 }"
          :style="{ left: pct(c.startMs), width: pct(c.endMs - c.startMs) }"
          :title="`${time(c.startMs)} ${c.title}`"
        >
          <span>{{ c.title }}</span>
        </div>
      </div>
      <div class="marks">
        <div
          v-for="h in editor.highlights.value"
          :key="h.id"
          class="mark"
          :class="{ selected: h.id === editor.selectedId.value }"
          :style="{ left: pct(h.startMs), width: `max(3px, ${pct(h.endMs - h.startMs)})`, background: colourOf(h.colour) }"
          :title="h.text"
          @pointerdown.stop="editor.play(h)"
        />
      </div>
      <div class="window" :style="{ left: pct(windowStart), width: pct(zoom) }" />
      <div class="playhead" :style="{ left: pct(editor.currentMs.value) }" />
    </div>

    <div class="zoom-bar row small">
      <button class="quiet" :disabled="windowStart <= 0" title="Earlier" @click="windowStart = clampStart(windowStart - zoom / 2)">‹</button>
      <span class="mono muted">{{ time(windowStart) }} – {{ time(windowEnd) }}</span>
      <button class="quiet" :disabled="windowEnd >= duration" title="Later" @click="windowStart = clampStart(windowStart + zoom / 2)">›</button>
      <span class="spacer" />
      <span class="muted">Zoom</span>
      <button v-for="z in ZOOMS" :key="z" class="quiet" :class="{ on: zoom === z }" @click="zoom = z">{{ z / 1000 }}s</button>
      <button class="small" @click="addAtPlayhead">New highlight at playhead</button>
    </div>

    <div ref="lane" class="lane" @pointerdown="laneDown">
      <span v-for="(w, i) in visibleWords" :key="i" class="word" :style="{ left: wpct(w.start) }">{{ w.text }}</span>
      <div
        v-for="h in visibleHighlights"
        :key="h.id"
        class="span"
        :class="{ selected: h.id === editor.selectedId.value }"
        :style="{ left: wpct(span(h).startMs), width: wwidth(span(h).startMs, span(h).endMs), '--c': colourOf(h.colour) }"
        @pointerdown.stop="editor.select(h.id)"
      >
        <template v-if="h.id === editor.selectedId.value">
          <span class="handle start" title="Drag to change the start" @pointerdown="dragEdge($event, h, 'start')" />
          <span class="handle end" title="Drag to change the end" @pointerdown="dragEdge($event, h, 'end')" />
          <span class="len small mono">{{ seconds(span(h).endMs - span(h).startMs) }}</span>
        </template>
      </div>
      <div v-if="pending" class="span pending" :style="{ left: wpct(pending.startMs), width: wwidth(pending.startMs, pending.endMs) }" />
      <div
        v-if="sweep"
        class="span pending"
        :style="{ left: wpct(Math.min(sweep.from, sweep.to)), width: wwidth(Math.min(sweep.from, sweep.to), Math.max(sweep.from, sweep.to)) }"
      />
      <div class="playhead" :style="{ left: wpct(editor.currentMs.value) }" />
    </div>

    <div v-if="pending" class="pending-bar row small">
      <span>New highlight <span class="mono">{{ time(pending.startMs) }} – {{ time(pending.endMs) }}</span> · {{ seconds(pending.endMs - pending.startMs) }}</span>
      <span class="spacer" />
      <button class="quiet" @click="editor.seek(pending.startMs, pending.endMs)">Play</button>
      <button class="quiet" @click="pending = null">Cancel</button>
      <button class="primary" @click="editor.addHighlight(pending.startMs, pending.endMs)">Make highlight</button>
    </div>
    <p v-else class="hint small muted">Drag across the lane to pick a new highlight. Select one to drag its edges, which snap to words.</p>
  </div>
</template>

<style scoped>
.timeline {
  display: grid;
  gap: 6px;
  user-select: none;
}

.overview {
  position: relative;
  height: 54px;
  border-radius: 6px;
  background: var(--panel);
  border: 1px solid var(--line);
  overflow: hidden;
  cursor: pointer;
}

.chapters,
.marks {
  position: absolute;
  left: 0;
  right: 0;
}

.chapters {
  top: 0;
  height: 26px;
}

.chapter {
  position: absolute;
  top: 0;
  bottom: 0;
  background: rgba(242, 240, 234, 0.06);
  border-right: 1px solid var(--bg);
  overflow: hidden;
}

.chapter.odd {
  background: rgba(242, 240, 234, 0.1);
}

.chapter span {
  display: block;
  padding: 5px 6px;
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--muted);
}

.marks {
  top: 32px;
  height: 16px;
}

.mark {
  position: absolute;
  top: 0;
  bottom: 0;
  border-radius: 2px;
  opacity: 0.85;
}

.mark.selected {
  opacity: 1;
  outline: 2px solid var(--ink);
  outline-offset: 1px;
}

.window {
  position: absolute;
  top: 0;
  bottom: 0;
  background: rgba(242, 240, 234, 0.05);
  border-left: 1px solid rgba(242, 240, 234, 0.35);
  border-right: 1px solid rgba(242, 240, 234, 0.35);
  pointer-events: none;
}

.playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  margin-left: -1px;
  background: var(--danger);
  pointer-events: none;
}

.zoom-bar {
  gap: 4px;
}

.zoom-bar .on {
  color: var(--ink);
  background: var(--soft);
}

.lane {
  position: relative;
  height: 76px;
  border-radius: 6px;
  background: var(--panel);
  border: 1px solid var(--line);
  overflow: hidden;
  cursor: crosshair;
  touch-action: none;
}

.word {
  position: absolute;
  top: 8px;
  font-size: 11px;
  color: var(--faint);
  white-space: nowrap;
  pointer-events: none;
}

.span {
  position: absolute;
  top: 28px;
  bottom: 8px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--c) 62%, var(--panel));
  border: 1px solid color-mix(in srgb, var(--c) 70%, transparent);
  cursor: pointer;
}

.span.selected {
  background: color-mix(in srgb, var(--c) 85%, var(--panel));
  border: 2px solid var(--c);
}

.span.pending {
  --c: #f2f0ea;
  background: repeating-linear-gradient(-45deg, rgba(242, 240, 234, 0.06) 0 6px, rgba(242, 240, 234, 0.14) 6px 12px);
  border: 1px dashed var(--ink);
  pointer-events: none;
}

.handle {
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 12px;
  cursor: ew-resize;
  background: var(--c);
}

.handle.start {
  left: -6px;
  border-radius: 4px 0 0 4px;
}

.handle.end {
  right: -6px;
  border-radius: 0 4px 4px 0;
}

.len {
  position: absolute;
  right: 10px;
  bottom: 2px;
  color: var(--ink);
}

.pending-bar {
  padding: 6px 8px;
  background: var(--soft);
  border-radius: 6px;
}

.hint {
  margin: 0;
}
</style>

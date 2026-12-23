<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useEditor } from "../lib/editor.ts";
import { time } from "../lib/format.ts";
import { colourOf } from "../lib/render.ts";

const editor = useEditor();
const root = ref<HTMLElement | null>(null);
const follow = ref(true);
const picked = ref<{ startMs: number; endMs: number } | null>(null);
let lit: HTMLElement | null = null;

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * The whole transcript as one HTML string, a paragraph per speaker turn, so a two-hour episode isn't twenty
 * thousand Vue components. Words inside a highlight are underlined in its colour.
 */
const html = computed(() => {
  const words = editor.words.value;
  const spans = editor.highlights.value;
  let out = "";
  let h = 0;
  words.forEach((w, i) => {
    if (i === 0 || w.speaker !== words[i - 1]!.speaker) {
      if (i) out += "</p>";
      out += `<p><span class="who">${time(w.start)}</span>`;
    }
    while (h < spans.length && spans[h]!.endMs <= w.start) h++;
    const inside = h < spans.length && spans[h]!.startMs < w.end ? spans[h] : undefined;
    const style = inside ? ` style="text-decoration-color:${colourOf(inside.colour)}" class="in"` : "";
    out += `<span data-i="${i}"${style}>${escape(w.text)}</span> `;
  });
  return out + (words.length ? "</p>" : "");
});

function wordIndexAt(ms: number): number {
  const words = editor.words.value;
  let lo = 0;
  let hi = words.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid]!.start <= ms) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

watch(editor.currentMs, (ms) => {
  const i = wordIndexAt(ms);
  const el = i >= 0 ? root.value?.querySelector<HTMLElement>(`[data-i="${i}"]`) : null;
  if (el === lit) return;
  lit?.classList.remove("now");
  el?.classList.add("now");
  lit = el ?? null;
  if (el && follow.value && root.value) {
    const r = el.getBoundingClientRect();
    const box = root.value.getBoundingClientRect();
    if (r.top < box.top + 40 || r.bottom > box.bottom - 40) root.value.scrollTop += r.top - box.top - box.height / 3;
  }
});

const indexOf = (node: Node | null) => {
  const el = node instanceof Element ? node : node?.parentElement;
  const span = el?.closest<HTMLElement>("[data-i]");
  return span ? Number(span.dataset.i) : null;
};

function onUp(e: MouseEvent) {
  const sel = getSelection();
  const words = editor.words.value;
  if (!sel || sel.isCollapsed) {
    picked.value = null;
    const i = indexOf(e.target as Node);
    if (i !== null) editor.seek(words[i]!.start);
    return;
  }
  const a = indexOf(sel.anchorNode);
  const b = indexOf(sel.focusNode);
  if (a === null || b === null) return;
  const [first, last] = a < b ? [a, b] : [b, a];
  picked.value = { startMs: words[first]!.start, endMs: words[last]!.end };
}

async function make() {
  if (!picked.value) return;
  await editor.addHighlight(picked.value.startMs, picked.value.endMs);
  picked.value = null;
  getSelection()?.removeAllRanges();
}
</script>

<template>
  <div class="transcript">
    <div class="row bar small">
      <label class="row muted"><input v-model="follow" type="checkbox" /> Follow the player</label>
      <span class="spacer" />
      <template v-if="picked">
        <span class="mono">{{ time(picked.startMs) }} – {{ time(picked.endMs) }}</span>
        <button class="small" @click="editor.seek(picked.startMs, picked.endMs)">Play</button>
        <button class="small primary" @click="make">Make highlight</button>
      </template>
      <span v-else class="muted">Click a word to jump there. Select words to make a highlight.</span>
    </div>
    <div v-if="editor.words.value.length" ref="root" class="text" @mouseup="onUp" v-html="html" />
    <p v-else class="muted">The transcript appears here once the episode is transcribed.</p>
  </div>
</template>

<style scoped>
.transcript {
  display: grid;
  gap: 8px;
}

.bar {
  min-height: 30px;
}

.text {
  max-height: 60vh;
  overflow-y: auto;
  padding: 4px 14px 4px 2px;
  line-height: 1.7;
}

.text :deep(p) {
  margin: 0 0 14px;
}

.text :deep(.who) {
  display: block;
  font-size: 11px;
  color: var(--faint);
}

.text :deep([data-i]) {
  cursor: pointer;
  border-radius: 2px;
}

.text :deep([data-i]:hover) {
  background: var(--soft);
}

.text :deep(.in) {
  text-decoration-line: underline;
  text-decoration-thickness: 3px;
  text-underline-offset: 4px;
}

.text :deep(.now) {
  background: color-mix(in srgb, var(--accent) 38%, transparent);
  color: #fff;
}
</style>

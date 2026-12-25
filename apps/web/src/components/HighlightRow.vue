<script setup lang="ts">
import type { Highlight } from "@day39/core";
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { useEditor } from "../lib/editor.ts";
import { seconds, slug, time } from "../lib/format.ts";
import { canClip, type ClipLayout } from "../lib/render.ts";
import { download, shareFile } from "../lib/share.ts";
import BackgroundPicker from "./BackgroundPicker.vue";

const props = defineProps<{ h: Highlight; index: number }>();
const editor = useEditor();

const selected = computed(() => editor.selectedId.value === props.h.id);
const editing = ref(false);
const draft = ref("");
const confirmDelete = ref(false);
const preview = ref<string | null>(null);
const note = ref("");
const box = ref<HTMLTextAreaElement | null>(null);

const progress = (layout: ClipLayout) => editor.rendering.get(`${props.h.id}|${layout}`);
const clipReady = (layout: ClipLayout) => editor.hasFreshClip(props.h, layout);
/** A video episode can make both layouts; an audio one only the audiogram. */
const layouts = computed<{ id: ClipLayout; label: string }[]>(() =>
  editor.episode.value?.mediaKind === "video"
    ? [
        { id: "video", label: "Video" },
        { id: "audiogram", label: "Audiogram" },
      ]
    : [{ id: "audiogram", label: "Audiogram" }],
);
const clippable = computed(() => canClip(props.h.startMs, props.h.endMs));
const name = computed(() => `${slug(editor.episode.value?.title ?? "episode")}-${String(props.index + 1).padStart(2, "0")}`);
const caption = computed(() => `“${props.h.text}”\n\n${editor.credit.value}`);

async function edit() {
  draft.value = props.h.text;
  editing.value = true;
  await nextTick();
  box.value?.focus();
}

async function save() {
  editing.value = false;
  const text = draft.value.trim();
  if (text && text !== props.h.text) await editor.editHighlight(props.h, { text });
}

// The card preview is drawn when the row opens, and again whenever the highlight changes.
watch(
  () => [selected.value, props.h.text, props.h.background ?? props.h.colour, editor.credit.value] as const,
  async ([open]) => {
    if (!open) return;
    const blob = await editor.card(props.h);
    if (preview.value) URL.revokeObjectURL(preview.value);
    preview.value = URL.createObjectURL(blob);
  },
  { immediate: true },
);
onUnmounted(() => preview.value && URL.revokeObjectURL(preview.value));

async function getCard() {
  return { blob: await editor.card(props.h), file: `${name.value}-card.png` };
}

async function getClip(layout: ClipLayout) {
  const clip = await editor.clip(props.h, layout);
  return clip ? { blob: clip.blob, file: `${name.value}-${layout}.${clip.ext}` } : null;
}

async function save_(what: "card" | ClipLayout) {
  const got = what === "card" ? await getCard() : await getClip(what);
  if (got) download(got.blob, got.file);
}

async function share(what: "card" | ClipLayout) {
  const got = what === "card" ? await getCard() : await getClip(what);
  if (!got) return;
  const result = await shareFile(got.blob, got.file, caption.value);
  note.value = result === "downloaded" ? "This browser can't share files, so it downloaded it and copied the caption. On a phone, Share opens Instagram, TikTok and the rest." : "";
}
</script>

<template>
  <div class="row-wrap" :class="{ selected }" @click="editor.select(h.id)">
    <div class="head">
      <span class="swatch" />
      <button class="quiet play" title="Play this highlight" @click.stop="editor.play(h)">▶</button>
      <span class="mono small muted">{{ time(h.startMs) }} · {{ seconds(h.endMs - h.startMs) }}</span>
      <span v-if="h.source === 'user'" class="tag small">Yours</span>
      <span v-else-if="h.score !== null" class="tag small" :title="h.reason">{{ h.score }}/10</span>
      <span class="spacer" />
      <template v-if="!confirmDelete">
        <button class="quiet small" @click.stop="edit">Edit text</button>
        <button class="quiet small danger" @click.stop="confirmDelete = true">Delete</button>
      </template>
      <template v-else>
        <span class="small">Delete this highlight?</span>
        <button class="quiet small danger" @click.stop="editor.removeHighlight(h)">Delete</button>
        <button class="quiet small" @click.stop="confirmDelete = false">Keep</button>
      </template>
    </div>

    <textarea v-if="editing" ref="box" v-model="draft" rows="3" @click.stop @keydown.enter.exact.prevent="save" @keydown.esc="editing = false" @blur="save" />
    <p v-else class="text" @dblclick.stop="edit">{{ h.text }}</p>

    <div v-if="selected" class="open" @click.stop>
      <img v-if="preview" class="card" :src="preview" alt="Quote card preview" />
      <div class="actions">
        <p v-if="h.reason" class="small muted">{{ h.reason }}</p>
        <BackgroundPicker :h="h" />
        <div class="row">
          <span class="label small muted">Card</span>
          <button class="small" @click="save_('card')">Download PNG</button>
          <button class="small" @click="share('card')">Share</button>
        </div>
        <div v-for="l in layouts" :key="l.id" class="row">
          <span class="label small muted">{{ l.label }}</span>
          <template v-if="!clippable">
            <span class="small muted">Clips are 3 to 90 seconds. Drag its edges on the timeline.</span>
          </template>
          <template v-else-if="progress(l.id) !== undefined">
            <span class="small">Recording {{ Math.round(progress(l.id)! * 100) }}%. Keep this tab open.</span>
          </template>
          <template v-else>
            <button class="small" @click="save_(l.id)">{{ clipReady(l.id) ? "Download" : "Make it" }}</button>
            <button class="small" @click="share(l.id)">Share</button>
          </template>
        </div>
        <p v-if="note" class="small muted">{{ note }}</p>
        <p class="small muted">Double-click the text to edit it. Moving the edges rereads the words, unless you've typed over them.</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.row-wrap {
  padding: 10px 12px;
  border-radius: var(--radius-button);
  border: 1px solid transparent;
  cursor: pointer;
}

.row-wrap:hover {
  background: var(--soft);
}

.row-wrap.selected {
  background: var(--night);
  border-color: var(--line-strong);
  cursor: default;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.swatch {
  width: 2px;
  height: 14px;
  border-radius: 1px;
  background: var(--ice);
  opacity: 0.45;
  flex: none;
}

.row-wrap.selected .swatch {
  opacity: 1;
}

.play {
  font-size: 11px;
  padding: 2px 6px;
}

.tag {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--soft);
  color: var(--ice);
}

.text {
  margin: 6px 0 0 10px;
  overflow-wrap: anywhere;
}

textarea {
  margin-top: 8px;
  resize: vertical;
}

.open {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  gap: 16px;
  margin: 12px 0 4px 10px;
}

.card {
  width: 150px;
  height: 150px;
  border-radius: var(--radius-button);
}

.actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
  align-content: start;
}

.actions p {
  margin: 0;
}

.actions .row {
  flex-wrap: wrap;
}

.label {
  width: 74px;
  flex: none;
}

/* Any narrower and each row of buttons beside the card would break in two. */
@container side (max-width: 490px) {
  .open {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

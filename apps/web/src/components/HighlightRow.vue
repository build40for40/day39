<script setup lang="ts">
import type { Highlight } from "@day39/core";
import { computed, nextTick, onUnmounted, ref, watch } from "vue";
import { useEditor } from "../lib/editor.ts";
import { seconds, slug, time } from "../lib/format.ts";
import { canClip, colourOf } from "../lib/render.ts";
import { download, shareFile } from "../lib/share.ts";

const props = defineProps<{ h: Highlight; index: number }>();
const editor = useEditor();

const selected = computed(() => editor.selectedId.value === props.h.id);
const editing = ref(false);
const draft = ref("");
const confirmDelete = ref(false);
const preview = ref<string | null>(null);
const note = ref("");
const box = ref<HTMLTextAreaElement | null>(null);

const progress = computed(() => editor.rendering.get(props.h.id));
const clipReady = computed(() => editor.hasFreshClip(props.h));
const clippable = computed(() => canClip(props.h.startMs, props.h.endMs));
const name = computed(() => `${slug(editor.episode.value?.title ?? "episode")}-${String(props.index + 1).padStart(2, "0")}`);
const caption = computed(() => `“${props.h.text}”\n\n${editor.credit(props.h)}`);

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
  () => [selected.value, props.h.text, props.h.colour, editor.credit(props.h)] as const,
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

async function getClip() {
  const clip = await editor.clip(props.h);
  return clip ? { blob: clip.blob, file: `${name.value}-clip.${clip.ext}` } : null;
}

async function save_(what: "card" | "clip") {
  const got = what === "card" ? await getCard() : await getClip();
  if (got) download(got.blob, got.file);
}

async function share(what: "card" | "clip") {
  const got = what === "card" ? await getCard() : await getClip();
  if (!got) return;
  const result = await shareFile(got.blob, got.file, caption.value);
  note.value = result === "downloaded" ? "This browser can't share files, so it downloaded it and copied the caption. On a phone, Share opens Instagram, TikTok and the rest." : "";
}
</script>

<template>
  <div class="row-wrap" :class="{ selected }" @click="editor.select(h.id)">
    <div class="head">
      <span class="swatch" :style="{ background: colourOf(h.colour) }" />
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
        <div class="row">
          <span class="label small muted">Card</span>
          <button class="small" @click="save_('card')">Download PNG</button>
          <button class="small" @click="share('card')">Share</button>
        </div>
        <div class="row">
          <span class="label small muted">Clip</span>
          <template v-if="!clippable">
            <span class="small muted">Clips are 3 to 90 seconds. Drag its edges on the timeline.</span>
          </template>
          <template v-else-if="progress !== undefined">
            <span class="small">Recording {{ Math.round(progress * 100) }}%. Keep this tab open.</span>
          </template>
          <template v-else>
            <button class="small" @click="save_('clip')">{{ clipReady ? "Download video" : "Make video" }}</button>
            <button class="small" @click="share('clip')">Share</button>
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
  border-radius: 12px;
  border: 1px solid transparent;
  cursor: pointer;
}

.row-wrap:hover {
  background: rgba(242, 240, 234, 0.03);
}

.row-wrap.selected {
  background: var(--panel);
  border-color: var(--line);
  cursor: default;
}

.head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.swatch {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  flex: none;
}

.play {
  font-size: 11px;
  padding: 2px 6px;
}

.tag {
  padding: 0 6px;
  border-radius: 3px;
  background: var(--soft);
  color: var(--muted);
}

.text {
  margin: 4px 0 0 16px;
}

textarea {
  margin-top: 6px;
  resize: vertical;
}

.open {
  display: grid;
  grid-template-columns: 150px 1fr;
  gap: 14px;
  margin: 10px 0 2px 16px;
}

.card {
  width: 150px;
  height: 150px;
  border-radius: 4px;
}

.actions {
  display: grid;
  gap: 8px;
  align-content: start;
}

.actions p {
  margin: 0;
}

.label {
  width: 34px;
}
</style>

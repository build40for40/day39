<script setup lang="ts">
import type { Chapter } from "@day39/core";
import { ref } from "vue";
import { useEditor } from "../lib/editor.ts";
import { time } from "../lib/format.ts";

const editor = useEditor();
const editing = ref<{ id: string; title: string; summary: string } | null>(null);
const confirming = ref<string | null>(null);

const current = (c: Chapter) => editor.currentMs.value >= c.startMs && editor.currentMs.value < c.endMs;

async function save() {
  const e = editing.value;
  editing.value = null;
  const c = e && editor.chapters.value.find((x) => x.id === e.id);
  if (!e || !c) return;
  // Pasted line breaks become spaces: each chapter is one line in the YouTube export.
  const [title, summary] = [e.title, e.summary].map((t) => t.replace(/\s+/g, " ").trim()) as [string, string];
  if (title && (title !== c.title || summary !== c.summary)) await editor.editChapter(c, { title, summary });
}
</script>

<template>
  <div class="chapters">
    <div class="row bar">
      <span class="muted small">{{ editor.chapters.value.length }} chapters</span>
      <span class="spacer" />
      <button class="small" @click="editor.addChapter(editor.currentMs.value)">Add chapter at {{ time(editor.currentMs.value) }}</button>
    </div>
    <div v-for="c in editor.chapters.value" :key="c.id" class="chapter" :class="{ current: current(c) }">
      <button class="quiet mono small time" title="Play from here" @click="editor.seek(c.startMs)">{{ time(c.startMs) }}</button>
      <div v-if="editing?.id === c.id" class="fields">
        <textarea v-model="editing.title" rows="2" maxlength="120" aria-label="Chapter title" @keydown.enter.prevent="save" @keydown.esc="editing = null" />
        <textarea v-model="editing.summary" rows="4" maxlength="500" aria-label="Chapter summary" placeholder="One-sentence summary" @keydown.enter.prevent="save" @keydown.esc="editing = null" />
        <div class="row">
          <button class="small primary" @click="save">Save</button>
          <button class="small quiet" @click="editing = null">Cancel</button>
        </div>
      </div>
      <div v-else class="body" @dblclick="editing = { id: c.id, title: c.title, summary: c.summary }">
        <strong>{{ c.title }}</strong>
        <span v-if="c.summary" class="muted small">{{ c.summary }}</span>
      </div>
      <div v-if="editing?.id !== c.id" class="tools">
        <template v-if="confirming !== c.id">
          <button class="quiet small" @click="editing = { id: c.id, title: c.title, summary: c.summary }">Edit</button>
          <button class="quiet small" title="Start this chapter where the player is" @click="editor.editChapter(c, { startMs: Math.round(editor.currentMs.value) })">
            Start here
          </button>
          <button class="quiet small danger" @click="confirming = c.id">Delete</button>
        </template>
        <template v-else>
          <button class="quiet small danger" @click="editor.removeChapter(c), (confirming = null)">Delete</button>
          <button class="quiet small" @click="confirming = null">Keep</button>
        </template>
      </div>
    </div>
    <p v-if="!editor.chapters.value.length" class="muted small">No chapters yet.</p>
    <p class="muted small">Chapters run until the next one starts. Download them for a YouTube description under Export.</p>
  </div>
</template>

<style scoped>
.chapters {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}

.bar {
  flex-wrap: wrap;
  margin-bottom: 8px;
}

.chapter {
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr) auto;
  gap: 8px;
  align-items: start;
  padding: 8px 8px;
  border-radius: var(--radius-button);
  border-left: 2px solid transparent;
}

.chapter.current {
  background: var(--night);
  border-left-color: var(--ice);
}

.time {
  justify-self: start;
}

.body {
  display: grid;
  gap: 2px;
  padding-top: 3px;
  overflow-wrap: anywhere;
}

.body strong {
  font-weight: var(--weight-strong);
}

.fields {
  grid-column: 2 / -1;
  display: grid;
  gap: 8px;
}

/* As tall as the text. A browser without field-sizing uses the rows instead. */
.fields textarea {
  display: block;
  field-sizing: content;
  resize: vertical;
}

.tools {
  display: flex;
  gap: 4px;
}

@container side (max-width: 420px) {
  .chapter {
    grid-template-columns: 56px minmax(0, 1fr);
  }

  .tools {
    grid-column: 2;
    flex-wrap: wrap;
    margin-left: -8px;
  }
}
</style>

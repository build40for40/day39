<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { api } from "../api.ts";
import ChapterList from "../components/ChapterList.vue";
import ExportPanel from "../components/ExportPanel.vue";
import HighlightRow from "../components/HighlightRow.vue";
import Player from "../components/Player.vue";
import Timeline from "../components/Timeline.vue";
import TranscriptView from "../components/TranscriptView.vue";
import { createEditor } from "../lib/editor.ts";
import { isWorking, STATUS, time } from "../lib/format.ts";
import { go } from "../router.ts";

const props = defineProps<{ id: string }>();
const editor = createEditor(props.id);
const tab = ref<"highlights" | "chapters" | "transcript" | "export">("highlights");
const renaming = ref<string | null>(null);
const confirmDelete = ref(false);

onMounted(editor.start);
onUnmounted(editor.stop);

const episode = editor.episode;
const working = computed(() => episode.value && isWorking(episode.value.status));
const playable = computed(() => episode.value && episode.value.status !== "uploading");

async function rename() {
  const title = renaming.value?.trim();
  renaming.value = null;
  if (title && title !== episode.value?.title) await editor.rename(title);
}

async function remove() {
  await api.remove(props.id);
  go("/studio");
}
</script>

<template>
  <div v-if="!editor.detail.value" class="page muted">{{ editor.error.value || "Loading…" }}</div>

  <div v-else-if="episode" class="page">
    <div class="head row">
      <a class="muted small" href="/day39/studio" @click.prevent="go('/studio')">← Episodes</a>
      <input v-if="renaming !== null" v-model="renaming" class="title-input" type="text" @keydown.enter="rename" @keydown.esc="renaming = null" @blur="rename" />
      <h1 v-else title="Double-click to rename" @dblclick="renaming = episode.title">{{ episode.title }}</h1>
      <span class="muted small mono">{{ editor.durationMs.value ? time(editor.durationMs.value) : "" }}</span>
      <span class="spacer" />
      <template v-if="!confirmDelete">
        <button class="quiet small" @click="renaming = episode.title">Rename</button>
        <button class="quiet small danger" @click="confirmDelete = true">Delete episode</button>
      </template>
      <template v-else>
        <span class="small">Delete the episode, its file and everything made from it?</span>
        <button class="small danger" @click="remove">Delete</button>
        <button class="quiet small" @click="confirmDelete = false">Keep</button>
      </template>
    </div>

    <p v-if="working" class="notice">{{ STATUS[episode.status] }}… This page updates by itself, and you can leave and come back.</p>
    <p v-else-if="episode.status === 'failed'" class="notice row">
      <span class="error">It stopped: {{ episode.error }}</span>
      <span class="spacer" />
      <button class="small" @click="editor.retry">Try again</button>
    </p>
    <p v-else-if="episode.status === 'uploading'" class="notice">This upload didn't finish. Delete the episode and upload the file again.</p>
    <p v-if="editor.error.value" class="notice error">{{ editor.error.value }}</p>

    <div v-if="playable" class="grid">
      <div class="left">
        <Player />
        <Timeline />
      </div>
      <div class="right">
        <nav class="tabs">
          <button v-for="t in ['highlights', 'chapters', 'transcript', 'export'] as const" :key="t" :class="{ on: tab === t }" @click="tab = t">
            {{ t[0]!.toUpperCase() + t.slice(1) }}
            <span v-if="t === 'highlights'" class="count">{{ editor.highlights.value.length }}</span>
          </button>
        </nav>
        <div v-if="tab === 'highlights'" class="list">
          <p v-if="!editor.highlights.value.length" class="muted small">
            {{ working ? "Highlights appear here when they're found." : "No highlights. Make one on the timeline or from the transcript." }}
          </p>
          <HighlightRow v-for="(h, i) in editor.highlights.value" :key="h.id" :h="h" :index="i" />
        </div>
        <ChapterList v-else-if="tab === 'chapters'" />
        <TranscriptView v-else-if="tab === 'transcript'" />
        <ExportPanel v-else />
      </div>
    </div>
  </div>
</template>

<style scoped>
.page {
  max-width: 1360px;
  margin: 0 auto;
  padding: 24px 24px 60px;
  display: grid;
  gap: 14px;
}

.head h1 {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.title-input {
  max-width: 480px;
  font-size: 18px;
  font-weight: 700;
}

.notice {
  margin: 0;
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 22px;
  align-items: start;
}

.left {
  display: grid;
  gap: 12px;
  position: sticky;
  top: 12px;
}

.right {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.tabs {
  display: flex;
  gap: 2px;
  border-bottom: 1px solid var(--line);
}

.tabs button {
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: none;
  padding: 7px 10px;
  color: var(--muted);
}

.tabs button.on {
  color: var(--ink);
  border-bottom-color: var(--accent);
}

.count {
  margin-left: 4px;
  font-size: 11px;
  color: var(--faint);
}

.list {
  display: grid;
  gap: 2px;
}

@media (max-width: 900px) {
  .grid {
    grid-template-columns: 1fr;
  }

  .left {
    position: static;
  }
}
</style>

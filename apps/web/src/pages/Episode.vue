<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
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

// The side panel: dragged wider or narrower by its edge, or hidden, and remembered.
const SIDE_KEY = "day39.side";
const sideWidth = ref(Number(localStorage.getItem(SIDE_KEY)) || 440);
const sideOpen = ref(localStorage.getItem(`${SIDE_KEY}.open`) !== "0");
const work = ref<HTMLElement | null>(null);
watch(sideWidth, (w) => localStorage.setItem(SIDE_KEY, String(Math.round(w))));
watch(sideOpen, (o) => localStorage.setItem(`${SIDE_KEY}.open`, o ? "1" : "0"));

function resize(e: PointerEvent) {
  const box = work.value?.getBoundingClientRect();
  if (!box) return;
  const handle = e.currentTarget as HTMLElement;
  handle.setPointerCapture(e.pointerId);
  const move = (m: PointerEvent) => (sideWidth.value = Math.min(Math.max(300, box.right - m.clientX), box.width * 0.62));
  const end = () => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", end);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", end);
}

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
      <a class="back-link small" href="/day39/studio" @click.prevent="go('/studio')">← Episodes</a>
      <input v-if="renaming !== null" v-model="renaming" class="title-input" type="text" @keydown.enter="rename" @keydown.esc="renaming = null" @blur="rename" />
      <h1 v-else title="Double-click to rename" @dblclick="renaming = episode.title">{{ episode.title }}</h1>
      <span class="muted small mono">{{ editor.durationMs.value ? time(editor.durationMs.value) : "" }}</span>
      <span class="spacer" />
      <template v-if="!confirmDelete">
        <button v-if="playable && !sideOpen" class="small" @click="sideOpen = true">Show panel</button>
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

    <div v-if="playable" ref="work" class="work" :class="{ closed: !sideOpen }" :style="{ '--side': `${sideWidth}px` }">
      <div class="main">
        <Player />
        <Timeline />
      </div>
      <div v-if="sideOpen" class="resizer" title="Drag to resize. Double-click to hide." @pointerdown.prevent="resize" @dblclick="sideOpen = false" />
      <aside v-if="sideOpen" class="side panel">
        <nav class="tabs">
          <button v-for="t in ['highlights', 'chapters', 'transcript', 'export'] as const" :key="t" :class="{ on: tab === t }" @click="tab = t">
            {{ t[0]!.toUpperCase() + t.slice(1) }}
            <span v-if="t === 'highlights'" class="count">{{ editor.highlights.value.length }}</span>
          </button>
          <span class="spacer" />
          <button class="quiet hide" title="Hide the panel" aria-label="Hide the panel" @click="sideOpen = false">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        </nav>
        <div class="side-body">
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
      </aside>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: calc(100vh - 64px);
  padding: 12px 24px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.head {
  flex: none;
  flex-wrap: wrap;
}

.back-link {
  color: var(--ice);
  text-decoration: none;
}

.back-link:hover {
  color: var(--white);
}

.head h1 {
  font-size: 22px;
  font-weight: var(--weight-display);
  letter-spacing: var(--tracking-display);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.title-input {
  max-width: 480px;
  font-size: 18px;
  font-weight: var(--weight-strong);
}

.notice {
  margin: 0;
  flex: none;
}

.work {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 12px var(--side);
}

.work.closed {
  grid-template-columns: minmax(0, 1fr);
}

.main {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  min-width: 0;
}

.resizer {
  cursor: col-resize;
  position: relative;
  touch-action: none;
}

.resizer::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  translate: -50% -50%;
  width: 2px;
  height: 44px;
  border-radius: 2px;
  background: var(--line);
  transition: background 0.15s;
}

.resizer:hover::after {
  background: var(--ice);
}

.side {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
  /* What's inside fits itself to the panel's width, which people drag, not the window's. */
  container: side / inline-size;
}

.side-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
}

.tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  border-bottom: 1px solid var(--line);
  flex: none;
}

.tabs button {
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: none;
  padding: 12px 10px 10px;
  color: var(--muted);
  font-weight: var(--weight-text);
}

.tabs button:hover:not(:disabled) {
  color: var(--ink);
  background: none;
}

.tabs button.on {
  color: var(--ink);
  font-weight: var(--weight-strong);
  border-bottom-color: var(--ice);
}

.tabs button.hide {
  padding: 6px;
  border-radius: var(--radius-button);
  border-bottom: none;
}

.tabs button.hide:hover:not(:disabled) {
  background: var(--soft);
}

.hide svg {
  width: 16px;
  height: 16px;
  display: block;
}

.count {
  margin-left: 4px;
  font-size: 12px;
  color: var(--muted);
}

.list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
}

@container side (max-width: 400px) {
  .tabs {
    gap: 0;
    padding: 0 4px;
  }

  .tabs button:not(.hide) {
    padding-inline: 5px;
    font-size: 13px;
  }

  .count {
    display: none;
  }
}

@media (max-width: 900px) {
  .page {
    height: auto;
    padding: 12px 16px 24px;
  }

  .work,
  .work.closed {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .main :deep(.stage) {
    flex: none;
    aspect-ratio: 16 / 10;
  }

  .resizer {
    display: none;
  }

  .side {
    max-height: 80vh;
  }
}
</style>

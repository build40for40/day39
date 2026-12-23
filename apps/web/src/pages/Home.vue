<script setup lang="ts">
import { EPISODE_WINDOW_DAYS, MAX_EPISODES, MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL, type Episode } from "@day39/core";
import { onMounted, onUnmounted, ref } from "vue";
import { api, upload } from "../api.ts";
import { bytes, isWorking, STATUS, time } from "../lib/format.ts";
import { go } from "../router.ts";

const episodes = ref<Episode[] | null>(null);
const file = ref<File | null>(null);
const title = ref("");
const progress = ref<number | null>(null);
const error = ref("");
const dragging = ref(false);

async function load() {
  episodes.value = (await api.episodes()).episodes;
}

let timer: number | undefined;
onMounted(async () => {
  await load();
  // Keeps the statuses fresh while anything is still being worked on.
  timer = window.setInterval(() => episodes.value?.some((e) => isWorking(e.status)) && load(), 5000);
});
onUnmounted(() => clearInterval(timer));

function choose(f: File | undefined) {
  error.value = "";
  if (!f) return;
  if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|wav|aac|ogg|flac|mp4|mov|webm|mkv)$/i.test(f.name)) {
    error.value = "That isn't an audio or video file.";
    return;
  }
  if (f.size > MAX_UPLOAD_BYTES) {
    error.value = `That file is ${bytes(f.size)}, and the most we can take is ${MAX_UPLOAD_LABEL}.`;
    return;
  }
  file.value = f;
  title.value = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
}

function drop(e: DragEvent) {
  dragging.value = false;
  choose(e.dataTransfer?.files[0]);
}

async function start() {
  if (!file.value || !title.value.trim()) return;
  error.value = "";
  progress.value = 0;
  try {
    const id = await upload(file.value, title.value.trim(), (f) => (progress.value = f));
    go(`/episode/${id}`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    progress.value = null;
  }
}
</script>

<template>
  <div class="home">
    <div class="intro">
      <h1>Your studio</h1>
      <p class="muted">Upload an episode and it comes back as chapters, clips and quote cards, usually in a few minutes.</p>
    </div>
    <section
      class="drop panel"
      :class="{ dragging }"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="drop"
    >
      <template v-if="!file">
        <div class="drop-icon" aria-hidden="true"><span /><span /><span /><span /><span /></div>
        <h2>Drop an episode here</h2>
        <p class="muted">Audio (MP3, M4A, WAV) or video (MP4, MOV), up to {{ MAX_UPLOAD_LABEL }}. You get {{ MAX_EPISODES }} episodes every {{ EPISODE_WINDOW_DAYS }} days.</p>
        <label class="pick">
          <input type="file" accept="audio/*,video/*" @change="choose(($event.target as HTMLInputElement).files?.[0])" />
          <span class="button primary">Choose a file</span>
        </label>
      </template>
      <template v-else>
        <div class="row">
          <strong>{{ file.name }}</strong>
          <span class="muted small">{{ bytes(file.size) }}</span>
          <span class="spacer" />
          <button v-if="progress === null" class="quiet small" @click="file = null">Change</button>
        </div>
        <label class="field">
          <span class="muted small">Episode title</span>
          <input v-model="title" type="text" :disabled="progress !== null" @keydown.enter="start" />
        </label>
        <div v-if="progress !== null" class="bar"><div :style="{ width: `${Math.round(progress * 100)}%` }" /></div>
        <div class="row">
          <button class="primary" :disabled="progress !== null || !title.trim()" @click="start">
            {{ progress === null ? "Upload and find highlights" : `Uploading ${Math.round(progress * 100)}%` }}
          </button>
          <span class="muted small">Keep this page open until the upload finishes. After that you can leave while it works.</span>
        </div>
      </template>
      <p v-if="error" class="error">{{ error }}</p>
    </section>

    <section class="list">
      <h2 class="cap muted">Episodes</h2>
      <p v-if="episodes && !episodes.length" class="muted">Nothing yet. Upload an episode to start.</p>
      <a v-for="e in episodes ?? []" :key="e.id" class="item" :href="`/day39/episode/${e.id}`" @click.prevent="go(`/episode/${e.id}`)">
        <span class="kind cap">{{ e.mediaKind === "video" ? "Video" : "Audio" }}</span>
        <span class="title">{{ e.title }}</span>
        <span class="muted small mono">{{ e.durationMs ? time(e.durationMs) : "" }}</span>
        <span class="status small" :class="e.status"><i />{{ STATUS[e.status] }}</span>
      </a>
    </section>
  </div>
</template>

<style scoped>
.home {
  max-width: 860px;
  margin: 0 auto;
  padding: 48px 24px 80px;
  display: grid;
  gap: 28px;
}

.intro h1 {
  font-size: clamp(30px, 4vw, 40px);
  letter-spacing: -0.03em;
}

.intro p {
  margin: 8px 0 0;
  font-size: 15px;
}

.drop {
  padding: 28px;
  display: grid;
  gap: 14px;
  border-radius: 20px;
  border: 1.5px dashed var(--line-strong);
  transition:
    border-color 0.15s,
    background 0.15s;
}

.drop:has(.drop-icon) {
  justify-items: center;
  text-align: center;
  padding: 48px 28px;
}

.drop.dragging {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 7%, var(--panel));
}

.drop h2 {
  font-size: 20px;
}

.drop p {
  margin: 0;
}

.drop-icon {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 36px;
  margin-bottom: 4px;
}

.drop-icon span {
  width: 5px;
  border-radius: 3px;
  background: var(--faint);
}

.drop-icon span:nth-child(1),
.drop-icon span:nth-child(5) {
  height: 12px;
}

.drop-icon span:nth-child(2),
.drop-icon span:nth-child(4) {
  height: 22px;
}

.drop-icon span:nth-child(3) {
  height: 36px;
  background: var(--accent);
}

.pick {
  margin-top: 6px;
}

.pick input {
  display: none;
}

.pick .button {
  display: inline-block;
  padding: 10px 20px;
}

.field {
  display: grid;
  gap: 6px;
}

.bar {
  height: 4px;
  background: var(--soft);
  border-radius: 2px;
  overflow: hidden;
}

.bar div {
  height: 100%;
  background: var(--accent);
  transition: width 0.2s;
}

.list {
  display: grid;
  gap: 6px;
}

.list h2 {
  margin-bottom: 6px;
}

.item {
  display: grid;
  grid-template-columns: 56px 1fr auto 170px;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--panel);
  border: 1px solid var(--line);
  text-decoration: none;
  transition: border-color 0.15s;
}

.item:hover {
  border-color: var(--line-strong);
}

.title {
  font-weight: 600;
  font-size: 15px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.kind {
  color: var(--muted);
}

.status {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 7px;
  color: var(--muted);
}

.status i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
}

.status.ready {
  color: var(--ink);
}

.status.ready i {
  background: var(--ok);
}

.status.failed {
  color: var(--danger);
}

.status.failed i {
  background: var(--danger);
}

@media (max-width: 600px) {
  .item {
    grid-template-columns: 1fr auto;
  }

  .kind,
  .item .mono {
    display: none;
  }
}
</style>

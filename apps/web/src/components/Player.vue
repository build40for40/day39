<script setup lang="ts">
import { captionAt } from "@day39/core";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useEditor } from "../lib/editor.ts";

const editor = useEditor();
const media = ref<HTMLMediaElement | null>(null);
const showSubtitles = ref(true);
let stopAt: number | null = null;
let frame = 0;

const caption = computed(() => (showSubtitles.value ? (captionAt(editor.captions.value, editor.currentMs.value)?.text ?? "") : ""));
const isVideo = computed(() => editor.episode.value?.mediaKind === "video");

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
});
onUnmounted(() => cancelAnimationFrame(frame));

function onPlay() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(loop);
}

function onSeeking() {
  // A seek by hand forgets any "play until".
  if (media.value && stopAt !== null && Math.abs(media.value.currentTime * 1000 - editor.currentMs.value) > 500) stopAt = null;
  sync();
}
</script>

<template>
  <div class="player" :class="{ video: isVideo }">
    <div class="stage">
      <video
        v-if="isVideo"
        ref="media"
        :src="editor.src"
        preload="metadata"
        playsinline
        controls
        @loadedmetadata="editor.playerDurationMs.value = (media?.duration ?? 0) * 1000"
        @play="onPlay"
        @seeking="onSeeking"
        @timeupdate="sync"
      />
      <div v-else class="audio-stage">
        <p class="audio-caption">{{ caption || (editor.words.value.length ? "" : "Subtitles appear here once the episode is transcribed.") }}</p>
      </div>
      <p v-if="isVideo && caption" class="overlay">{{ caption }}</p>
    </div>
    <audio
      v-if="!isVideo"
      ref="media"
      :src="editor.src"
      preload="metadata"
      controls
      @loadedmetadata="editor.playerDurationMs.value = (media?.duration ?? 0) * 1000"
      @play="onPlay"
      @seeking="onSeeking"
      @timeupdate="sync"
    />
    <label class="toggle small muted"><input v-model="showSubtitles" type="checkbox" /> Subtitles</label>
  </div>
</template>

<style scoped>
.player {
  display: grid;
  gap: 8px;
}

.stage {
  position: relative;
  border-radius: 8px;
  overflow: hidden;
  background: #111;
}

video {
  display: block;
  width: 100%;
  max-height: 52vh;
  background: #000;
}

.overlay {
  position: absolute;
  left: 50%;
  bottom: 54px;
  transform: translateX(-50%);
  max-width: 86%;
  margin: 0;
  padding: 4px 10px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-size: clamp(14px, 2.2vw, 20px);
  font-weight: 500;
  text-align: center;
  pointer-events: none;
}

.audio-stage {
  aspect-ratio: 16 / 7;
  display: grid;
  place-items: center;
  padding: 24px;
  background: radial-gradient(120% 90% at 50% 100%, #24201f, #0e0e10);
}

.audio-caption {
  margin: 0;
  color: #fff;
  font-family: "Archivo Black", sans-serif;
  font-size: clamp(18px, 3vw, 28px);
  line-height: 1.25;
  text-align: center;
}

audio {
  width: 100%;
}

.toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  justify-self: end;
}
</style>

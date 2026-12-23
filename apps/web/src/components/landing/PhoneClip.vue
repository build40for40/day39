<script setup lang="ts">
// A pretend 9:16 clip in a phone, laid out like the real ones (src/lib/render.ts): show and title at the top,
// the video or a waveform in the middle, captions four words at a time, and a progress bar.
import { computed } from "vue";

const props = defineProps<{
  kind: "video" | "audio";
  colour: string;
  show: string;
  title: string;
  quote: string;
  /** Which caption is on screen. */
  at?: number;
}>();

const chunks = computed(() => {
  const words = props.quote.split(/\s+/);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += 4) out.push(words.slice(i, i + 4).join(" "));
  return out;
});

const at = computed(() => props.at ?? 0);
const progress = computed(() => ((at.value + 1) / chunks.value.length) * 100);
const bars = Array.from({ length: 28 }, (_, i) => 0.3 + 0.7 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)));
</script>

<template>
  <div class="phone" :style="{ '--clip': colour }">
    <div class="screen">
      <div class="notch" />
      <p class="show">{{ show }}</p>
      <p class="title">{{ title }}</p>

      <div v-if="kind === 'video'" class="video">
        <svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="160" height="90" fill="#1a2026" />
          <rect x="0" y="62" width="160" height="28" fill="#11161a" />
          <circle cx="46" cy="38" r="11" fill="#333d47" />
          <path d="M26 72c0-14 9-22 20-22s20 8 20 22z" fill="#333d47" />
          <circle cx="114" cy="36" r="11" fill="#3e4a55" />
          <path d="M94 72c0-14 9-22 20-22s20 8 20 22z" fill="#3e4a55" />
          <rect x="70" y="40" width="7" height="13" rx="3.5" fill="#66737f" />
          <rect x="83" y="38" width="7" height="13" rx="3.5" fill="#66737f" />
          <rect x="73" y="53" width="1.5" height="18" fill="#66737f" />
          <rect x="86" y="51" width="1.5" height="20" fill="#66737f" />
        </svg>
      </div>
      <div v-else class="wave" aria-hidden="true">
        <span v-for="(h, i) in bars" :key="i" :style="{ '--h': h }" />
      </div>

      <p class="caption">
        {{ chunks[at] }}
      </p>
      <div class="progress"><div :style="{ width: `${progress}%` }" /></div>
    </div>
  </div>
</template>

<style scoped>
.phone {
  width: 100%;
  aspect-ratio: 9 / 18.5;
  border-radius: 34px;
  padding: 7px;
  background: #151a1f;
  border: 1px solid rgba(205, 234, 255, 0.22);
  box-shadow:
    0 30px 80px -20px rgba(0, 0, 0, 0.8),
    inset 0 0 0 1px rgba(0, 0, 0, 0.6);
}

.screen {
  position: relative;
  height: 100%;
  border-radius: 28px;
  overflow: hidden;
  background: var(--clip);
  color: #fff;
  display: flex;
  flex-direction: column;
  padding: 16% 9% 9%;
  container-type: inline-size;
}

.notch {
  position: absolute;
  top: 2.6%;
  left: 50%;
  translate: -50%;
  width: 30%;
  height: 3.4%;
  border-radius: 99px;
  background: #000;
}

.show {
  margin: 0;
  font: 500 5cqi/1.5 "Archivo Variable", sans-serif;
  opacity: 0.72;
}

.title {
  margin: 1.5cqi 0 0;
  font: 400 8.4cqi/1.15 "Archivo Black", sans-serif;
}

.video {
  margin: auto -9.9% 0;
  aspect-ratio: 16 / 9;
}

.video svg {
  display: block;
  width: 100%;
  height: 100%;
}

.wave {
  margin-top: auto;
  height: 30%;
  display: flex;
  align-items: center;
  gap: 1.6%;
}

.wave span {
  flex: 1;
  height: calc(var(--h) * 100%);
  border-radius: 99px;
  background: #fff;
}

.caption {
  margin: 9% 0 auto;
  min-height: 3.6em;
  text-align: center;
  font: 400 9.4cqi/1.2 "Archivo Black", sans-serif;
}

.progress {
  height: 1.2cqi;
  min-height: 3px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.25);
  overflow: hidden;
}

.progress div {
  height: 100%;
  background: #fff;
}
</style>

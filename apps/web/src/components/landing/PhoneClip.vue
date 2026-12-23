<script setup lang="ts">
// A pretend 9:16 clip in a phone, laid out like the real ones (src/lib/render.ts): show and title at the top,
// the video or a waveform in the middle, captions four words at a time, and a progress bar.
import { computed, onMounted, onUnmounted, ref } from "vue";

const props = defineProps<{
  kind: "video" | "audio";
  colour: string;
  show: string;
  title: string;
  quote: string;
  /** Milliseconds a caption stays up. */
  pace?: number;
}>();

const chunks = computed(() => {
  const words = props.quote.split(/\s+/);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += 4) out.push(words.slice(i, i + 4).join(" "));
  return out;
});

const at = ref(0);
let timer: number | undefined;
onMounted(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  timer = window.setInterval(() => (at.value = (at.value + 1) % chunks.value.length), props.pace ?? 900);
});
onUnmounted(() => clearInterval(timer));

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
          <rect width="160" height="90" fill="#1d1a22" />
          <rect x="0" y="62" width="160" height="28" fill="#141217" />
          <circle cx="46" cy="38" r="11" fill="#3a3440" />
          <path d="M26 72c0-14 9-22 20-22s20 8 20 22z" fill="#3a3440" />
          <circle cx="114" cy="36" r="11" fill="#453d4c" />
          <path d="M94 72c0-14 9-22 20-22s20 8 20 22z" fill="#453d4c" />
          <rect x="70" y="40" width="7" height="13" rx="3.5" fill="#6b6370" />
          <rect x="83" y="38" width="7" height="13" rx="3.5" fill="#6b6370" />
          <rect x="73" y="53" width="1.5" height="18" fill="#6b6370" />
          <rect x="86" y="51" width="1.5" height="20" fill="#6b6370" />
        </svg>
      </div>
      <div v-else class="wave" aria-hidden="true">
        <span v-for="(h, i) in bars" :key="i" :style="{ '--h': h, animationDelay: `${(i % 7) * -0.13}s` }" />
      </div>

      <p class="caption">
        <Transition name="cap" mode="out-in">
          <span :key="at">{{ chunks[at] }}</span>
        </Transition>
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
  background: #1b1b1e;
  border: 1px solid rgba(255, 255, 255, 0.12);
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
  font-size: 5cqi;
  opacity: 0.72;
  font-weight: 500;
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
  transform-origin: center;
  animation: talk 1.1s ease-in-out infinite alternate;
}

@keyframes talk {
  from {
    transform: scaleY(0.35);
  }
  to {
    transform: scaleY(1);
  }
}

.caption {
  margin: 9% 0 auto;
  min-height: 3.6em;
  text-align: center;
  font: 400 9.4cqi/1.2 "Archivo Black", sans-serif;
}

.cap-enter-active,
.cap-leave-active {
  transition:
    opacity 0.14s,
    transform 0.14s;
}

.cap-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.cap-leave-to {
  opacity: 0;
  transform: translateY(-6px);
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
  transition: width 0.3s linear;
}

@media (prefers-reduced-motion: reduce) {
  .wave span {
    animation: none;
  }
}
</style>

<script setup lang="ts">
import one from "../../assets/landing/clip-1.avif";
import two from "../../assets/landing/clip-2.avif";
import three from "../../assets/landing/clip-3.avif";
import four from "../../assets/landing/clip-4.avif";
import five from "../../assets/landing/clip-5.avif";

defineProps<{ moment: number; busy: boolean }>();

const footage = [one, two, three, four, five];
</script>

<template>
  <div class="clip" :class="{ busy }" aria-hidden="true">
    <template v-for="(src, i) in footage" :key="src">
      <img class="blur" :class="{ off: i !== moment }" :src="src" alt="" width="720" height="900" />
      <img class="video" :class="{ off: i !== moment }" :src="src" alt="" width="720" height="900" />
    </template>
    <span class="progress" />
  </div>
</template>

<style scoped>
/* What drawClipFrame in lib/render.ts draws for a 4:5 video with no title, credit or captions. 1080px is 100cqw. */
.clip {
  aspect-ratio: 9 / 16;
  overflow: hidden;
  container-type: size;
  background: var(--night);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--ice) 14%, transparent);
  transition: filter 0.3s;
}

.busy {
  filter: brightness(0.35);
}

.clip > * {
  position: absolute;
}

.off {
  opacity: 0;
}

.blur {
  inset: -4%;
  width: 108%;
  height: 108%;
  object-fit: cover;
  filter: blur(6cqw) brightness(0.6);
}

.video {
  top: 25.4cqw;
  width: 100%;
  height: auto;
}

.progress {
  inset: 166.4cqw 7.4cqw auto;
  height: max(3px, 1.1cqw);
  border-radius: 1cqw;
  background: linear-gradient(var(--white) 0 0) 0 / calc(var(--played) * 100%) no-repeat rgb(255 255 255 / 0.3);
}
</style>

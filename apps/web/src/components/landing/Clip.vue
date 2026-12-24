<script setup lang="ts">
// Laid out as drawClipFrame in src/lib/render.ts does for footage shot at 4:5, in hundredths of the clip's own width. The curtain draws the picture and what surrounds it. A real clip also carries its title and captions.
import { computed } from "vue";
import { phrases } from "./episode.ts";

const props = defineProps<{ picked: number; time: number; shots?: string }>();

const phrase = computed(() => phrases[props.picked]!);
const done = computed(() => Math.min(1, Math.max(0, (props.time - phrase.value.start) / (phrase.value.end - phrase.value.start))));
</script>

<template>
  <figure class="clip" role="img" aria-label="A sample vertical clip of a podcaster in headphones talking into a microphone">
    <div class="picture" :style="shots && { backgroundImage: `url(${shots})`, backgroundPositionY: `${phrase.speaker * 100}%` }" />
    <div class="progress"><div :style="{ width: `${done * 100}%` }" /></div>
  </figure>
</template>

<style scoped>
.clip {
  margin: 0;
  overflow: hidden;
  position: relative;
  aspect-ratio: 9 / 16;
  container-type: inline-size;
}

.clip > * {
  position: absolute;
}

.picture {
  top: 31.67cqi;
  width: 100cqi;
  height: 125cqi;
  background-size: 400% 200%;
}

.progress {
  left: 7.4%;
  right: 7.4%;
  top: calc(166.95cqi - 1.5px);
  height: 3px;
  background: rgba(255, 255, 255, 0.25);
}

.progress div {
  height: 100%;
  background: #fff;
}
</style>

<script setup lang="ts">
// A 9:16 clip of 4:5 footage, laid out as src/lib/render.ts lays it out. An export also has a title and captions, and a
// thinner progress line. This one has no words, because nothing is being said.
import { computed } from "vue";
import her from "../../assets/landing/her-840.avif";
import herSmall from "../../assets/landing/her-420.avif";
import him from "../../assets/landing/him-840.avif";
import himSmall from "../../assets/landing/him-420.avif";
import type { Stretch } from "./episode.ts";
import { clamp } from "./room.ts";

const SPEAKERS = {
  her: { large: her, small: herSmall, alt: "A woman with curly hair and headphones, mid-sentence at a podcast microphone, in front of a wall of thin lights. The photo is generated." },
  him: { large: him, small: himSmall, alt: "A man with grey hair and headphones, mid-sentence at a podcast microphone, in front of a wall of thin lights. The photo is generated." },
};

const props = defineProps<{ who: keyof typeof SPEAKERS; clip: Stretch; heard: number; open: number }>();
const shot = computed(() => SPEAKERS[props.who]);
const progress = computed(() => clamp((props.heard - props.clip.from) / (props.clip.to - props.clip.from)));
</script>

<template>
  <div class="clip">
    <img class="halo" :src="shot.small" alt="" width="420" height="525" :style="{ opacity: open * 0.4 }" />
    <div class="frame" :style="{ clipPath: `inset(0 ${100 - open * 100}% 0 0)`, visibility: open > 0 ? 'visible' : 'hidden' }">
      <img class="blur" :src="shot.small" alt="" width="420" height="525" />
      <div class="video">
        <img
          :src="shot.small"
          :srcset="`${shot.small} 420w, ${shot.large} 840w`"
          sizes="(max-width: 760px) 280px, 440px"
          width="840"
          height="1050"
          :alt="shot.alt"
          :style="{ scale: 1 + progress * 0.05 }"
        />
      </div>
      <div class="progress"><i :style="{ transform: `scaleX(${progress})` }" /></div>
    </div>
  </div>
</template>

<style scoped>
.clip {
  position: relative;
  aspect-ratio: 9 / 16;
  container-type: inline-size;
}

.halo {
  position: absolute;
  inset: 4% -6%;
  width: 112%;
  height: 92%;
  filter: blur(48px);
}

.frame {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #000;
}

.blur {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  scale: 1.15;
  filter: blur(4cqi) brightness(0.6);
}

.video {
  position: absolute;
  top: 25.4cqi;
  width: 100%;
  aspect-ratio: 4 / 5;
  overflow: hidden;
}

.video img {
  display: block;
  width: 100%;
  height: 100%;
  transform-origin: 50% 35%;
}

.progress {
  position: absolute;
  bottom: 10.4cqi;
  left: 7.4cqi;
  right: 7.4cqi;
  height: 1.1cqi;
  background: rgba(255, 255, 255, 0.3);
}

.progress i {
  display: block;
  height: 100%;
  background: #fff;
  transform-origin: left;
}
</style>

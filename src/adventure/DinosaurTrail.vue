<script setup lang="ts">
import riverbank from './dinosaur-art/riverbank.webp'
import ferns from './dinosaur-art/ferns.webp'
import triceratops from './dinosaur-art/triceratops.webp'

defineProps<{ tracks: number; reveal: boolean }>()
</script>

<template>
  <div
    class="trail-scene"
    role="img"
    :aria-label="reveal ? `A Triceratops steps out of the ferns. ${tracks} footprints in the trail.` : `${tracks} footprints in the trail.`"
  >
    <img class="riverbank" :src="riverbank" alt="" />
    <div v-show="reveal" class="dinosaur">
      <img :src="triceratops" alt="" />
    </div>
    <img class="ferns" :src="ferns" alt="" />
    <div class="tracks" aria-hidden="true">
      <span v-for="track in tracks" :key="track" class="track" :style="{ gridColumn: track }"></span>
    </div>
  </div>
</template>

<style scoped>
.trail-scene {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  height: clamp(9rem, 37vw, 15rem);
  margin: .6rem 0;
  border: 1px solid #7b8958;
  border-radius: .65rem;
  background: #9a9c63;
}
.riverbank { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 66%; }
.ferns {
  position: absolute;
  z-index: 2;
  width: 55%;
  height: 87%;
  inset: auto -12% 13% auto;
  object-fit: contain;
  object-position: center bottom;
  pointer-events: none;
}
.dinosaur {
  position: absolute;
  z-index: 1;
  width: 67%;
  height: 80%;
  bottom: 14%;
  right: 24%;
  animation: emerge 2.3s cubic-bezier(.25, .65, .42, 1) .45s both;
}
.dinosaur img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center bottom;
  animation: footsteps .55s ease-in-out .45s 4 both;
}
.tracks {
  position: absolute;
  z-index: 3;
  inset: auto 5% 6%;
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  align-items: center;
  height: 23%;
  pointer-events: none;
}
.track {
  --step-offset: .24rem;
  width: 76%;
  max-width: 1.9rem;
  aspect-ratio: 1.06;
  justify-self: center;
  background: #573922;
  clip-path: polygon(44% 100%, 29% 95%, 23% 81%, 27% 65%, 8% 56%, 2% 40%, 5% 25%, 15% 24%, 34% 42%, 33% 16%, 40% 4%, 51% 1%, 59% 12%, 58% 41%, 77% 24%, 89% 24%, 95% 35%, 88% 52%, 70% 65%, 73% 81%, 65% 95%);
  transform: translateY(var(--step-offset)) rotate(65deg);
  animation: stamp .4s ease-out both;
}
.track:nth-child(even) { --step-offset: -.24rem; }
@keyframes stamp {
  from { opacity: 0; transform: translateY(var(--step-offset)) rotate(65deg) scale(1.6); }
  to { opacity: 1; transform: translateY(var(--step-offset)) rotate(65deg) scale(1); }
}
@keyframes emerge {
  0% { opacity: 0; transform: translateX(84%); }
  12% { opacity: 1; }
  100% { opacity: 1; transform: translateX(0); }
}
@keyframes footsteps {
  0%, 100% { transform: translateY(0) rotate(0); }
  50% { transform: translateY(-3%) rotate(-1.3deg); }
}
@media (prefers-reduced-motion: reduce) {
  .dinosaur, .dinosaur img, .track { animation: none; }
}
</style>

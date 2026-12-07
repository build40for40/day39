<script setup lang="ts">
import { computed } from 'vue'
import atlas from './mystery-reveals.webp'

const props = defineProps<{ stop: number; clues: number; reveal: boolean; title: string; progress: string; icon: string }>()
const position = computed(() => {
  const cell = props.stop - 1
  return `${(cell % 4) * 100 / 3}% ${Math.floor(cell / 4) * 100}%`
})
</script>

<template>
  <div class="mystery-scene" :class="`stop-${stop}`"
    role="img" :aria-label="reveal ? title : `${clues} of 10. ${progress}.`">
    <div class="reveal-art" :class="{ shown: reveal }" aria-hidden="true"
      :style="{ backgroundImage: `url('${atlas}')`, backgroundPosition: position }"></div>
    <div class="tokens" aria-hidden="true">
      <span v-for="slot in 10" :key="slot" class="slot">
        <span v-if="slot <= clues" class="token">{{ icon }}</span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.mystery-scene {
  --sky: #d9e9cb;
  --horizon: #99b680;
  --ground: #d4bc90;
  --motion: uncover;
  position: relative;
  isolation: isolate;
  height: clamp(9rem, 34vw, 13rem);
  overflow: hidden;
  margin: .55rem 0;
  border: 1px solid #777253;
  border-radius: .7rem;
  background: radial-gradient(ellipse at 40% 30%, #fff9d9 0%, transparent 58%),
    linear-gradient(var(--sky), var(--horizon) 63%, var(--ground) 64% 100%);
}
.stop-2 { --sky: #eadcb5; --horizon: #b6986f; --ground: #c68f66; --motion: tablet; }
.stop-3 { --sky: #f8e5aa; --horizon: #ebbf73; --ground: #d4a65f; --motion: build; }
.stop-4 { --sky: #f6e6c8; --horizon: #bb8860; --ground: #9d7057; --motion: print; }
.stop-5 { --sky: #ccecf8; --horizon: #9ecadb; --ground: #d1b18b; --motion: flight; }
.stop-6 { --sky: #becce9; --horizon: #a2b6df; --ground: #898eaf; --motion: launch; }
.stop-7 { --sky: #b7b5d3; --horizon: #8d8da9; --ground: #bdbbc4; --motion: moonwalk; }
.tokens {
  position: absolute;
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: .22rem;
  inset: auto 4% 7%;
}
.slot { display: grid; place-items: center; min-width: 0; aspect-ratio: 1; border-radius: .38rem; background: #40281427; }
.token {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  color: #46331d;
  background: #fff7db;
  box-shadow: inset 0 -.15rem #c5a577;
  font-size: clamp(.75rem, 3vw, 1.3rem);
  line-height: 1;
  animation: collect .32s ease-out both;
}
.reveal-art {
  position: absolute;
  width: clamp(6.8rem, 29vw, 10rem);
  aspect-ratio: 1;
  left: 50%;
  bottom: 23%;
  translate: -50% 0;
  background-size: 400% 200%;
  background-repeat: no-repeat;
  visibility: hidden;
}
.reveal-art.shown { visibility: visible; animation: var(--motion) 2.1s ease-in-out .35s both; }
@keyframes collect { from { opacity: 0; transform: translateY(-.8rem) scale(1.35); } to { opacity: 1; transform: none; } }
@keyframes uncover { from { opacity: 0; transform: translateY(35%) rotate(-24deg); } 65% { opacity: 1; transform: translateY(-9%) rotate(6deg); } to { transform: none; } }
@keyframes tablet { from { opacity: 0; clip-path: inset(50% 0); transform: rotate(10deg); } to { opacity: 1; clip-path: inset(0); transform: none; } }
@keyframes build { 0% { clip-path: inset(90% 0 0); } 37% { clip-path: inset(60% 0 0); } 66% { clip-path: inset(30% 0 0); } 100% { clip-path: inset(0); } }
@keyframes print { from { opacity: 0; transform: translateY(-20%); } 55% { opacity: 1; transform: translateY(6%) scaleY(.94); } 76% { transform: translateY(-4%); } to { transform: none; } }
@keyframes flight { from { opacity: 0; transform: translate(-135%, 34%); } 70% { opacity: 1; transform: translate(-8%, 0) rotate(-7deg); } to { transform: none; } }
@keyframes launch { from { opacity: 0; transform: translateY(80%); } 40% { opacity: 1; } 84% { transform: translateY(-12%); } to { transform: none; } }
@keyframes moonwalk { 0% { opacity: 0; transform: translate(-125%, 10%); } 30% { opacity: 1; transform: translate(-75%, -7%); } 55% { transform: translate(-45%, 0); } 78% { transform: translate(-15%, -7%); } 100% { transform: none; } }
@media (prefers-reduced-motion: reduce) { .reveal-art.shown, .token { animation: none; } }
</style>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import HeroOutfit from '../make/HeroOutfit.vue'
import { totalBadges } from './stops'

const base = import.meta.env.BASE_URL
const heading = ref<HTMLElement>()
const celebration = ref(0)
const colours = ['#f7c859', '#ec91a6', '#8ad9c0', '#b6a4f5', '#f4f4ff']
const confetti = Array.from({ length: 32 }, (_, index) => ({
  left: `${(index * 47 + 7) % 100}%`,
  background: colours[index % colours.length],
  '--fall': `${(index % 7 - 3) * 1.5}rem`,
  '--spin': `${(index % 2 ? -1 : 1) * (270 + index * 21)}deg`,
  animationDelay: `${index % 9 * 90}ms`,
  animationDuration: `${2100 + index % 6 * 190}ms`,
}))

onMounted(() => heading.value?.focus())
</script>

<template>
  <article class="finale" aria-labelledby="finale-heading">
    <div :key="celebration" class="party">
      <div class="confetti" aria-hidden="true">
        <span v-for="(piece, index) in confetti" :key="index" :style="piece"></span>
      </div>
      <div class="medal"><span aria-hidden="true">✦</span>{{ totalBadges }} badges<span aria-hidden="true">✦</span></div>
      <h2 id="finale-heading" ref="heading" tabindex="-1">You did it,<br />time explorer!</h2>
      <div class="crew" aria-label="Robot, Frog and Dragon celebrating" role="img">
        <div class="dancer robot"><HeroOutfit world="space" hero="robot" /></div>
        <div class="dancer frog"><HeroOutfit world="jungle" hero="frog" /></div>
        <div class="dancer dragon"><HeroOutfit world="sea" hero="dragon" /></div>
      </div>
    </div>
    <p>Eight mysteries solved. The time map is complete!</p>
    <div class="actions">
      <button type="button" @click="celebration++">Celebrate again</button>
      <a class="button" :href="`${base}?maker=1`">Make my own game</a>
    </div>
  </article>
</template>

<style scoped>
.finale {
  position: relative;
  overflow: hidden;
  border: 2px solid #9279d8;
  border-radius: 1.4rem;
  padding: clamp(.85rem, 3vw, 2rem);
  text-align: center;
  color: #fff6d8;
  background: radial-gradient(ellipse at 50% 60%, #4e3b8a, #181637 76%);
}
.party { position: relative; isolation: isolate; }
.confetti { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
.confetti span {
  position: absolute;
  top: 0;
  width: .38rem;
  height: .85rem;
  border-radius: .1rem;
  opacity: 0;
  animation: confetti-fall ease-in both;
}
.medal {
  display: inline-flex;
  align-items: center;
  gap: .65rem;
  margin-top: .3rem;
  padding: .45rem .9rem;
  border: 2px solid #ffe18a;
  border-radius: 999px;
  color: #41282c;
  background: #ffd76a;
  box-shadow: 0 .22rem #b66a3c;
  font-weight: 900;
  animation: badge-pop .7s cubic-bezier(.25,.8,.35,1.25) both;
}
h2 {
  margin: .8rem auto .4rem;
  font-size: clamp(2.3rem, 8vw, 4.2rem);
  line-height: .96;
  letter-spacing: -.055em;
}
h2:focus-visible { outline: 2px solid #ffe18a; outline-offset: .25rem; }
.crew { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); max-width: 29rem; margin: 0 auto; padding: 1.8rem .3rem .3rem; }
.dancer { animation: cheer .75s ease-in-out 4; }
.dancer .hero-outfit { width: 100%; margin: auto; }
.robot { --lean: -11deg; animation-delay: .1s; }
.frog { --lean: 5deg; animation-delay: .23s; }
.dragon { --lean: 11deg; animation-delay: .37s; }
.finale p { position: relative; margin: .25rem 0 1.1rem; }
.actions { position: relative; display: flex; justify-content: center; flex-wrap: wrap; gap: .55rem; }
.actions > * { width: auto; border: 2px solid #ffd76a; color: #2b1b4b; background: #ffd76a; }
.actions button { background: #332455; color: #fff6d8; border-color: #b6a4f5; }
@keyframes badge-pop { from { opacity: 0; transform: scale(.55); } to { opacity: 1; transform: scale(1); } }
@keyframes cheer { 0%, 100% { transform: none; } 46% { transform: translateY(-1.35rem) rotate(var(--lean)); } }
@keyframes confetti-fall {
  0% { transform: translateY(-1rem); opacity: 0; }
  12%, 78% { opacity: 1; }
  100% { transform: translate(var(--fall), 19rem) rotate(var(--spin)); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .medal, .dancer, .confetti span { animation: none; }
  .confetti { display: none; }
}
</style>

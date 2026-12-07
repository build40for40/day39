<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import HeroOutfit from '../make/HeroOutfit.vue'
import NumberBlocks from '../make/NumberBlocks.vue'
import { makeQuestion } from '../make/design'
import DinosaurTrail from './DinosaurTrail.vue'
import dinosaurClues from './dinosaurClues.json'
import { playRobotStory } from './robotStory'
import { badgesPerStop, stops, totalBadges } from './stops'

const base = import.meta.env.BASE_URL
const progressKey = 'day39:adventure-badges'
function savedBadges() {
  try { return Number(localStorage.getItem(progressKey)) } catch { return 0 }
}
const replayingDinosaur = new URLSearchParams(window.location.search).has('dinosaur')
const saved = replayingDinosaur ? 0 : savedBadges()
const badges = ref(Number.isInteger(saved) && saved >= 0 && saved <= totalBadges ? saved : 0)
const active = ref(Math.floor(badges.value / badgesPerStop))
const playing = ref(badges.value % badgesPerStop !== 0)
const stop = computed(() => stops[active.value])
const dinosaurStop = computed(() => active.value === 0)
const clue = computed(() => dinosaurClues[badges.value])
const dinosaurFound = computed(() => dinosaurStop.value && badges.value === badgesPerStop)
const dinosaurVisible = ref(false)
const heading = ref<HTMLElement>()
const clueHeading = ref<HTMLElement>()
const feedback = ref('')
const correct = ref(false)
const choices = ref<number[]>([])
const question = ref(makeQuestion('count', 5))
const speech = typeof window.speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'
const range = ref<5 | 10>(5)
const finishedStop = computed(() => badges.value >= (active.value + 1) * badgesPerStop)
const prompt = computed(() => {
  switch (stop.value?.maths) {
    case 'spot': return 'How many can you spot?'
    case 'add': return 'How many altogether?'
    case 'make': return 'How many more to fill the frame?'
    case 'compare': return 'Which row has more?'
    case 'subtract': return `Take away ${question.value.second}. How many are left?`
    default: return 'How many can you count?'
  }
})

function newQuestion() {
  const current = stop.value
  if (!current) return
  range.value = badges.value % badgesPerStop < 5 ? 5 : 10
  question.value = makeQuestion(current.maths, range.value, question.value.key)
  choices.value = []
  feedback.value = ''
  correct.value = false
}

newQuestion()

function focusHeading() {
  void nextTick(() => heading.value?.focus())
}

function answer(value: number) {
  if (correct.value || finishedStop.value) return
  if (value !== question.value.answer) {
    choices.value.push(value)
    feedback.value = 'Count the pieces again, then tap another answer.'
    return
  }
  correct.value = true
  feedback.value = 'You found a number badge!'
  badges.value++
  if (!replayingDinosaur) {
    try { localStorage.setItem(progressKey, String(badges.value)) } catch { /* Play still works. */ }
  }
  if (dinosaurStop.value) {
    playClue()
    void nextTick(() => clueHeading.value?.focus())
  }
}

function continueStory() {
  if (finishedStop.value) {
    if (replayingDinosaur) {
      window.location.assign(base)
      return
    }
    if (dinosaurStop.value) stopStory()
    active.value++
    playing.value = false
  }
  newQuestion()
  focusHeading()
}

const storyVoice = ref<'idle' | 'loading' | 'playing' | 'done' | 'error'>('idle')
let stopRobot: (() => void) | undefined

function stopStory() {
  stopRobot?.()
  stopRobot = undefined
  storyVoice.value = 'idle'
}

function playClue() {
  stopStory()
  if (speech) window.speechSynthesis.cancel()
  const revealingThisClue = dinosaurFound.value
  const audio = new Audio(`${base}dinosaur/${badges.value}.mp3`)
  storyVoice.value = 'loading'
  audio.onplaying = () => {
    storyVoice.value = 'playing'
    if (revealingThisClue) dinosaurVisible.value = true
  }
  audio.onended = () => { storyVoice.value = 'done' }
  const onAudioError = () => {
    storyVoice.value = 'error'
    if (revealingThisClue) dinosaurVisible.value = true
  }
  audio.onerror = onAudioError
  stopRobot = () => {
    audio.onplaying = audio.onended = audio.onerror = null
    audio.pause()
    if (revealingThisClue) dinosaurVisible.value = true
  }
  void audio.play().catch(() => {
    if (audio.onerror) onAudioError()
  })
}

function startStop() {
  playing.value = true
  if (dinosaurStop.value && (storyVoice.value === 'idle' || storyVoice.value === 'error')) playClue()
}

function toggleRobot() {
  if (storyVoice.value === 'loading' || storyVoice.value === 'playing') {
    stopStory()
    return
  }
  if (dinosaurStop.value) {
    playClue()
    return
  }
  if (speech) window.speechSynthesis.cancel()
  storyVoice.value = 'loading'
  stopRobot = playRobotStory((status) => { storyVoice.value = status })
}

onBeforeUnmount(stopStory)

function read() {
  if (!stop.value) return
  stopStory()
  window.speechSynthesis.cancel()
  const text = playing.value ? prompt.value : `${stop.value.fact} ${stop.value.story}`
  const line = new SpeechSynthesisUtterance(text)
  line.lang = 'en-GB'
  window.speechSynthesis.speak(line)
}
</script>

<template>
  <main class="adventure">
    <header>
      <p class="eyebrow">Day 39 · Made for 5-year-olds</p>
      <h1>The History of the World <em>in 80 Numbers</em></h1>
      <p>Help Robot, Frog and Dragon fill their time map. Play their adventure, or make one of your own.</p>
      <div class="crew">
        <button class="robot-story" type="button" @click="toggleRobot">
          <HeroOutfit world="space" hero="robot" />
          <span>{{ storyVoice === 'loading' || storyVoice === 'playing' ? 'Stop the story' : 'Hear Robot’s dinosaur story' }}</span>
        </button>
        <HeroOutfit world="jungle" hero="frog" />
        <HeroOutfit world="sea" hero="dragon" />
      </div>
      <p class="story-status" role="status">
        {{ storyVoice === 'loading' ? 'Robot is getting ready…' : storyVoice === 'playing' ? 'Robot is telling a story.' : storyVoice === 'error' ? 'Robot couldn’t play the story. Tap Robot to try again.' : '' }}
      </p>
      <a v-if="!dinosaurStop" class="replay-mystery" :href="`${base}?dinosaur=1`">Replay the dinosaur mystery</a>
      <a :href="`${base}?maker=1`">Make my own game <span aria-hidden="true">↗</span></a>
    </header>

    <section class="journey" aria-label="Time map">
      <div class="meter">
        <label for="badges"><strong>{{ badges }} / {{ totalBadges }}</strong> number badges</label>
        <progress id="badges" :value="badges" :max="totalBadges" />
      </div>
      <ol class="route" aria-label="Adventure stops">
        <li v-for="(item, index) in stops" :key="item.title" :aria-current="active === index ? 'step' : undefined"
          :class="{ visited: badges >= (index + 1) * badgesPerStop }" :title="item.title">
          <span aria-hidden="true">{{ item.icon }}</span><span class="visually-hidden">{{ item.title }}</span>
        </li>
      </ol>

      <article v-if="stop" class="scene" :class="stop.world">
        <div class="scene-top">
          <HeroOutfit :world="stop.world" :hero="stop.hero" />
          <div>
            <p>{{ stop.number }}</p>
            <h2 ref="heading" tabindex="-1">{{ stop.title }}</h2>
          </div>
        </div>
        <section v-if="dinosaurStop" class="dinosaur-clue" aria-labelledby="clue-title">
          <div>
            <h3 id="clue-title" ref="clueHeading" tabindex="-1">{{ dinosaurFound ? 'You found a Triceratops!' : badges ? `Clue ${badges} of ${badgesPerStop}` : 'Who left these footprints?' }}</h3>
            <DinosaurTrail :tracks="badges" :reveal="dinosaurVisible" />
            <p aria-live="polite">{{ clue }}</p>
          </div>
          <button class="listen secondary" type="button" @click="toggleRobot">
            {{ storyVoice === 'playing' || storyVoice === 'loading' ? 'Stop Robot' : 'Listen to Robot' }}
          </button>
        </section>
        <button v-else-if="speech && !correct" class="listen secondary" type="button" @click="read">Read aloud</button>
        <template v-if="!playing">
          <p>{{ stop.fact }}</p>
          <p v-if="!dinosaurStop">{{ stop.story }}</p>
          <button type="button" @click="startStop">{{ dinosaurStop ? 'Follow the footprints' : 'Let’s go' }}</button>
        </template>
        <template v-else>
          <p v-if="!dinosaurFound" class="prompt">{{ dinosaurStop ? 'How many footprints can you count?' : prompt }}</p>
          <NumberBlocks v-if="!dinosaurFound" :key="`${active}:${question.key}`" :kind="stop.maths" :range="range" :first="question.first" :second="question.second" :icon="stop.icon" />
          <div v-if="!correct" class="answers">
            <button v-for="choice in question.choices" :key="choice" type="button" :disabled="choices.includes(choice)" :class="{ wrong: choices.includes(choice) }" @click="answer(choice)">
              <span v-if="choices.includes(choice)" aria-hidden="true">✕</span>
              {{ stop.maths === 'compare' ? ['Top', 'Same', 'Bottom'][choice] : choice }}
            </button>
          </div>
          <p class="feedback" :class="{ 'wrong-feedback': feedback && !correct }" role="status">
            <strong v-if="feedback && !correct">Try again!</strong> {{ feedback }}
          </p>
          <template v-if="correct">
            <a v-if="finishedStop" class="button secondary" :href="`${base}?maker=1&stop=${active + 1}`">Make my own {{ stop.title.toLowerCase() }} game</a>
            <button type="button" @click="continueStory">{{ finishedStop ? (replayingDinosaur ? 'Back to the time map' : 'Keep travelling') : dinosaurStop ? 'Follow the trail' : 'Next number' }}</button>
          </template>
        </template>
        <p v-if="(!playing && !dinosaurStop) || dinosaurFound" class="source"><a :href="stop.source" target="_blank" rel="noopener">Grown-ups · Read about this stop</a></p>
      </article>
      <article v-else class="scene space">
        <h2 ref="heading" tabindex="-1">The time map is complete!</h2>
        <p>You found all 80 number badges. Now it’s your turn to make an adventure.</p>
        <a class="button" :href="`${base}?maker=1`">Make my own game</a>
      </article>
    </section>
  </main>
</template>

<style scoped>
.adventure { max-width: 62rem; color-scheme: light; color: #202445; padding: clamp(1rem, 4vw, 3rem); }
:global(body:has(.adventure)) { background: #f8f3e9; }
header { text-align: center; margin-bottom: 1.4rem; }
.eyebrow { font-size: .88rem; font-weight: 800; color: #553778; }
h1 { max-width: 17ch; margin: .4rem auto; line-height: .96; font-size: clamp(2.35rem, 7vw, 5rem); letter-spacing: -.065em; }
h1 em { display: block; color: #623d88; font-style: normal; }
header a, .source a { color: #563580; font-weight: 700; }
.crew { display: flex; align-items: start; justify-content: center; margin: .6rem auto 0; }
.crew .robot-story { display: grid; justify-items: center; width: auto; max-width: 11rem; padding: 0 .5rem .45rem; margin: 0; color: #563580; background: #f2e6ff; border: 2px solid #7750a4; font-size: .86rem; }
.robot-story:hover { background: #e6d4f8; }
.robot-story:focus-visible { outline: 3px solid #573487; outline-offset: 3px; }
.story-status { min-height: 1.5em; margin: .3rem 0; font-size: .9rem; }
.crew .hero-outfit { width: clamp(4.5rem, 16vw, 8rem); }
.journey { max-width: 40rem; margin: auto; }
.meter { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: .8rem; font-size: .9rem; }
progress { width: 100%; accent-color: #644090; }
.route { list-style: none; display: grid; grid-template-columns: repeat(8, minmax(0,1fr)); gap: .3rem; padding: 0; margin: .7rem 0; }
.route li { background: #ede6da; border: 2px solid transparent; text-align: center; border-radius: .65rem; padding-block: .3rem; font-size: clamp(.85rem, 3vw, 1.5rem); }
.route li[aria-current] { border-color: #7750a4; background: #f2e6ff; }
.route li.visited { background: #d9edbe; }
.scene { padding: clamp(1rem, 3vw, 1.8rem); border: 2px solid #c8ba9f; border-radius: 1.4rem; background: #fffdf7; }
.scene.jungle { border-color: #98ba78; background: #f4fbe9; }
.scene.sea { border-color: #86b8bf; background: #edfafe; }
.scene.space { border-color: #b69ad6; background: #f7eeff; }
.scene-top { display: flex; align-items: center; gap: .7rem; }
.scene-top .hero-outfit { width: clamp(4rem, 12vw, 6rem); flex: none; }
.scene-top p { color: #5c4575; font-weight: 800; margin: 0; }
h2 { font-size: clamp(1.5rem, 4vw, 2.3rem); line-height: 1.1; margin: .22rem 0; }
button, .button { background: #553680; color: white; margin-top: .65rem; }
.listen { width: auto; padding: .4rem .8rem; min-height: 2.75rem; }
:deep(.secondary) { background: #fffdf8; color: #553680; border: 1px solid #b9a9cf; }
.replay-mystery { display: block; margin-bottom: .35rem; }
.dinosaur-clue { margin: .85rem 0; padding: .9rem; border: 2px solid #8aaa5c; border-radius: .85rem; background: #fffdf1; }
.dinosaur-clue h3 { margin: 0; font-size: clamp(1.2rem, 3vw, 1.6rem); line-height: 1.15; }
.dinosaur-clue p { margin: .45rem 0 0; }
.prompt { font-size: 1.2rem; font-weight: 800; }
.answers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .45rem; }
.answers button { padding-inline: .25rem; font-size: 1.24rem; }
.feedback { min-height: 1.5em; font-weight: 700; color: #38641e; }
.source { font-size: .78rem; margin: .65rem 0 0; }
.visually-hidden { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>

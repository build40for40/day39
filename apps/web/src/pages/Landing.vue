<script setup lang="ts">
import { PALETTE } from "@day39/core";
import { onBeforeUnmount, onMounted, ref } from "vue";
import Logo from "../components/Logo.vue";
import Lines from "../components/landing/Lines.vue";
import PhoneClip from "../components/landing/PhoneClip.vue";
import { go } from "../router.ts";

const studio = () => go("/studio");

// The section across the middle of the screen owns the page's one yellow line.
const glowing = ref("hero");
const page = ref<HTMLElement>();
let watcher: IntersectionObserver | undefined;
onMounted(() => {
  watcher = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) glowing.value = (e.target as HTMLElement).dataset.glow!;
    },
    { rootMargin: "-50% 0px -50% 0px" },
  );
  for (const el of page.value!.querySelectorAll("[data-glow]")) watcher.observe(el);
});
onBeforeUnmount(() => watcher?.disconnect());

// The made-up episode the page shows off. Same lines as the sample used to test the editor.
const SHOW = "Transfer Window Talk";
const QUOTE = "Every club falls in love with a player at exactly the wrong moment.";

// A waveform for the timeline band: 180 lines, the same every load.
const wave = Array.from({ length: 180 }, (_, i) => {
  const v = Math.abs(Math.sin(i * 0.37) * 0.6 + Math.sin(i * 1.91) * 0.3 + Math.sin(i * 0.07) * 0.25);
  return 0.12 + Math.min(1, v) * 0.88;
});

const chapters = [
  { at: 0, title: "Opening" },
  { at: 14, title: "Selling the star" },
  { at: 47, title: "The sporting director's job" },
  { at: 82, title: "Sign-off" },
];

const marks = [
  { from: 18, to: 24 },
  { from: 31, to: 36 },
  { from: 52, to: 60 },
  { from: 66, to: 70 },
  { from: 75, to: 80 },
];

const marked = (i: number) => marks.some((m) => i / 1.8 >= m.from && i / 1.8 <= m.to);

const picks = [
  { t: "0:06", text: "Honestly? I would have sold him in January.", score: 9 },
  { t: "0:16", text: "Every club falls in love with a player at exactly the wrong moment.", score: 9 },
  { t: "0:26", text: "Buy the one nobody has noticed. That is the whole job.", score: 8 },
];

const outputs = [
  ["Captioned clips", "1080×1920, sized for Reels, Shorts and TikTok. The video with captions, or an audiogram when the episode is audio only."],
  ["Quote cards", "A 1080×1080 card for every highlight, in one of six colours, with the show's name underneath."],
  ["Chapters", "Titled and timed, written the way YouTube reads them from a description."],
  ["Subtitles", "SRT and VTT for the whole episode, and a matching file for every clip."],
  ["The transcript", "Every word, as text with timestamps, to turn into show notes."],
  ["One ZIP", "All of it in a single download, named so it sorts in order."],
];
</script>

<template>
  <div ref="page" class="landing soundbite">
    <header class="bar">
      <div class="w bar-in">
        <a class="mark" href="/day39/" @click.prevent="go('/')"><Logo /> Soundbite</a>
        <span class="cap day">Day 39 of 40 for 40</span>
        <button class="nav" @click="studio">Open the studio</button>
      </div>
    </header>

    <section class="hero w" data-glow="hero">
      <div class="copy">
        <p class="cap label">For podcasters without an editor</p>
        <h1 class="display">One episode in. <span>A week of posts out.</span></h1>
        <p class="lede">
          Upload an episode, audio or video. Soundbite listens to all of it, splits it into chapters and pulls out the lines worth posting, as captioned
          clips and quote cards. Change anything you like, then download the lot or share it straight from your phone.
        </p>
        <div class="ctas">
          <button class="primary big" @click="studio">Upload an episode</button>
          <a class="button big" href="#how">How it works</a>
        </div>
        <p class="cap meta">Audio or video · Up to 2 GB · 5 uploads every 30 days</p>
      </div>

      <div class="stage" role="group" aria-label="A clip and a quote card made from one episode">
        <Lines class="stage-lines" :count="26" :lit="4" :on="glowing === 'hero'" />
        <div class="stage-phone">
          <PhoneClip kind="video" :colour="PALETTE[5]" :show="SHOW" title="Selling the star" :quote="QUOTE" />
        </div>
        <figure class="card" :style="{ background: PALETTE[1] }">
          <span class="q">“</span>
          <p>Sell the player everyone wants, and buy the one nobody has noticed.</p>
          <figcaption>{{ SHOW }} · The sporting director's job</figcaption>
        </figure>
        <div class="chip chip-a"><span class="cap">Chapter 3</span> 0:23 The sporting director's job</div>
        <div class="chip chip-b">15 highlights found</div>
      </div>
    </section>

    <section class="band" data-glow="timeline" aria-labelledby="map">
      <div class="w">
        <div class="band-head">
          <h2 id="map" class="h2">Every episode, mapped.</h2>
          <p class="body">
            Chapters, highlights and the transcript on one timeline. Drag a highlight's edge and it snaps to the nearest word. Drag across the empty lane
            to make your own.
          </p>
        </div>
        <div class="timeline" aria-hidden="true">
          <div class="tl-chapters">
            <span
              v-for="(c, i) in chapters"
              :key="c.title"
              :style="{ left: `${c.at}%`, width: `${(chapters[i + 1]?.at ?? 100) - c.at}%` }"
              ><b>{{ i + 1 }}</b><em>{{ c.title }}</em></span
            >
          </div>
          <div class="tl-body">
            <svg class="tl-wave" viewBox="0 0 900 100" preserveAspectRatio="none">
              <line v-for="(h, i) in wave" :key="i" :class="{ marked: marked(i) }" :x1="i * 5 + 2" :x2="i * 5 + 2" :y1="50 - h * 46" :y2="50 + h * 46" />
            </svg>
            <div class="tl-marks">
              <span v-for="m in marks" :key="m.from" :style="{ left: `${m.from}%`, width: `${m.to - m.from}%` }" />
            </div>
            <div class="playhead" :class="{ on: glowing === 'timeline' }" />
          </div>
          <ol class="tl-key">
            <li v-for="(c, i) in chapters" :key="c.title"><b>{{ i + 1 }}</b> {{ c.title }}</li>
          </ol>
        </div>
      </div>
    </section>

    <section id="how" class="w section" aria-labelledby="how-title">
      <p class="cap label">How it works</p>
      <div class="split">
        <h2 id="how-title" class="h2">Upload it. Claude listens. You post.</h2>
        <p class="body">
          The slow part of a podcast is everything after you stop recording. Soundbite does the first pass in the time it takes to make a coffee, and you
          keep the final say on every clip.
        </p>
      </div>

      <div class="steps">
        <article class="step">
          <span class="n">01</span>
          <h3>Drop in the episode</h3>
          <p>Audio or video, straight from your recorder or editor. Big files go up in parts, so a two-hour video is fine.</p>
          <div class="mini">
            <div class="file">
              <span class="ext">MP4</span>
              <span class="fname">ep-112-transfer-window.mp4</span>
              <span class="mono muted">1.4 GB</span>
            </div>
            <div class="up"><div /></div>
            <div class="kinds">
              <span v-for="k in ['MP3', 'M4A', 'WAV', 'MP4', 'MOV']" :key="k">{{ k }}</span>
            </div>
          </div>
        </article>

        <article class="step">
          <span class="n">02</span>
          <h3>It finds the moments</h3>
          <p>Every word is transcribed. Claude picks the lines that make sense on their own, then rereads each as a stranger scrolling past would.</p>
          <div class="mini picks">
            <div v-for="p in picks" :key="p.t" class="pick">
              <span class="mono muted">{{ p.t }}</span>
              <span class="ptext">{{ p.text }}</span>
              <span class="score mono">{{ p.score }}/10</span>
            </div>
          </div>
        </article>

        <article class="step">
          <span class="n">03</span>
          <h3>Fix it, then share it</h3>
          <p>Retime, rewrite or delete anything, or make your own from the transcript. Share through your phone, or download everything.</p>
          <div class="mini share">
            <div class="sheet-file">
              <span class="thumb" :style="{ background: PALETTE[5] }" />
              <span><b>clip-03.mp4</b><br /><span class="muted">0:14 · with captions</span></span>
            </div>
            <div class="apps">
              <span><i />Messages</span>
              <span><i />Save video</span>
              <span><i />Copy</span>
              <span><i class="more" />More</span>
            </div>
          </div>
        </article>
      </div>
    </section>

    <section class="w section kinds-grid" aria-labelledby="kinds-title">
      <div>
        <p class="cap label">Audio or video</p>
        <h2 id="kinds-title" class="h2">Filmed it? Clips with your faces. Didn't? Audiograms.</h2>
        <p class="body kinds-body">
          A video episode gives clips of the video itself with captions underneath. An audio-only show gets a moving waveform instead. Both carry the same
          captions, timed to the word.
        </p>
      </div>
      <div class="pair">
        <figure>
          <div class="pair-phone"><PhoneClip kind="video" :colour="PALETTE[5]" :show="SHOW" title="Selling the star" :quote="QUOTE" :at="1" /></div>
          <figcaption><b>Video in</b> The video, full width, captions below.</figcaption>
        </figure>
        <figure>
          <div class="pair-phone">
            <PhoneClip
              kind="audio"
              :colour="PALETTE[1]"
              :show="SHOW"
              title="The sporting director's job"
              quote="Sell the player everyone wants, and buy the one nobody has noticed."
            />
          </div>
          <figcaption><b>Audio in</b> An audiogram that moves with the voice.</figcaption>
        </figure>
      </div>
    </section>

    <section class="w section" aria-labelledby="get-title">
      <p class="cap label">What you get</p>
      <div class="split">
        <h2 id="get-title" class="h2">Everything an episode needs to travel.</h2>
        <p class="body">Make the clips you want, then take it all with you. Nothing is locked in here.</p>
      </div>
      <dl class="rules">
        <div v-for="[t, d] in outputs" :key="t">
          <dt>{{ t }}</dt>
          <dd>{{ d }}</dd>
        </div>
      </dl>
    </section>

    <section class="w section" aria-labelledby="fine-title">
      <p class="cap label">The fine print</p>
      <h2 id="fine-title" class="h2 narrow">You press post. Always.</h2>
      <ul class="fine">
        <li><b>Nothing is posted for you.</b> Sharing opens your phone's share sheet, so you pick the app and write the caption.</li>
        <li>
          <b>Two services help.</b> Your episode goes to AssemblyAI to be transcribed, and the transcript to Claude to find chapters and highlights.
        </li>
        <li><b>Clips are made in your browser,</b> in real time. A 30 second clip takes 30 seconds, so keep the tab open while it records.</li>
      </ul>
    </section>

    <section class="w end" data-glow="end">
      <div class="end-copy">
        <h2 class="display small-display">Got an episode out this week?</h2>
        <button class="primary big" @click="studio">Upload it</button>
      </div>
      <div class="end-lines"><Lines :count="26" :lit="16" :on="glowing === 'end'" /></div>
    </section>

    <footer class="foot">
      <div class="w">
        <p><b>Day 39 of 40 for 40.</b> Built live in a day.</p>
        <p>Open source under the <a href="https://github.com/build40for40/day39/blob/main/LICENSE">MIT licence</a>. Help yourself.</p>
        <nav class="cap">
          <a href="https://www.twitch.tv/40for40">Watch the build</a>
          <a href="https://github.com/build40for40/day39">Read the code</a>
          <a href="https://build40for40.com">All 40 days</a>
        </nav>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  --gutter: 24px;
  min-height: 100vh;
  overflow-x: clip;
  font-size: 16px;
}

.landing .cap,
.landing .mono {
  font-family: inherit;
  font-size: 14px;
  font-weight: 400;
  letter-spacing: 0;
  text-transform: none;
}

.landing b {
  font-weight: var(--weight-strong);
}

.w {
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 0 var(--gutter);
}

.bar {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--night);
  border-bottom: 1px solid var(--line);
}

.bar-in {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 68px;
}

.mark {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: var(--touch);
  text-decoration: none;
  font-weight: var(--weight-display);
  font-size: 22px;
  letter-spacing: var(--tracking-display);
}

.day {
  color: var(--muted);
}

.landing button,
.landing a.button {
  display: inline-flex;
  align-items: center;
  min-height: var(--touch);
  padding: 0 16px;
  border: var(--outline) solid var(--ice);
  border-radius: var(--radius-button);
  color: var(--ice);
  font-size: 15px;
  font-weight: var(--weight-strong);
  text-decoration: none;
}

.landing button:hover:not(:disabled),
.landing a.button:hover {
  border-color: var(--ice);
  background: var(--soft);
}

.landing button.primary {
  border-color: var(--ice);
  background: var(--ice);
  color: var(--night);
}

.landing button.primary:hover:not(:disabled) {
  border-color: #fff;
  background: #fff;
}

.landing button.big,
.landing a.big {
  min-height: 52px;
  padding: 0 20px;
}

.label {
  margin: 0 0 20px;
  color: var(--muted);
}

.display,
.h2 {
  font-weight: var(--weight-display);
  text-wrap: balance;
}

.display {
  font-size: clamp(2.6rem, 5vw, 4.25rem);
  line-height: 1.02;
  letter-spacing: var(--tracking-display);
}

.display span {
  display: block;
}

.hero {
  display: grid;
  gap: 48px;
  padding-top: 64px;
  padding-bottom: 96px;
  align-items: center;
}

.lede {
  margin: 28px 0 0;
  max-width: 34rem;
  color: var(--muted);
  font-size: 18px;
  line-height: 1.55;
}

.ctas {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 36px;
}

.meta {
  margin: 24px 0 0;
  color: var(--muted);
}

.stage {
  position: relative;
  --lit-end: 40%;
  width: min(100%, 440px);
  height: 520px;
  margin: 0 auto;
}

.stage-lines {
  inset: 0 calc(-1 * var(--gutter));
}

.stage-phone {
  position: absolute;
  right: 0;
  top: 56px;
  width: min(210px, 62%);
}

.card {
  position: absolute;
  left: 0;
  bottom: 90px;
  width: min(150px, 44%);
  aspect-ratio: 1;
  margin: 0;
  padding: 16px;
  border-radius: var(--radius-panel);
  color: #fff;
  display: flex;
  flex-direction: column;
  box-shadow: 0 24px 48px -16px #000;
  container-type: inline-size;
}

.card .q {
  font: 400 26cqi/0.8 "Archivo Black", sans-serif;
  opacity: 0.35;
  height: 15cqi;
}

.card p {
  margin: auto 0;
  font: 400 8.4cqi/1.2 "Archivo Black", sans-serif;
}

.card figcaption {
  font-family: "Archivo Variable", sans-serif;
  font-size: max(4.6cqi, 10px);
  opacity: 0.8;
}

.chip {
  position: absolute;
  display: flex;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--radius-button);
  background: var(--panel);
  border: 1px solid var(--line-strong);
  font-size: 14px;
  white-space: nowrap;
}

.chip .cap {
  color: var(--muted);
}

.chip-a {
  right: 0;
  bottom: 0;
}

.chip-b {
  right: 0;
  top: 0;
}

.band {
  padding: 144px 0 0;
}

.band-head,
.split {
  display: grid;
  gap: 20px 56px;
  align-items: end;
  margin-bottom: 48px;
}

.h2 {
  font-size: clamp(2rem, 4vw, 2.5rem);
  line-height: 1.1;
  letter-spacing: var(--tracking-display);
}

.narrow {
  margin-bottom: 40px;
}

.body {
  margin: 0;
  color: var(--muted);
  font-size: 17px;
  max-width: 34rem;
}

.timeline {
  padding: 20px;
  border-radius: var(--radius-panel);
  background: var(--panel);
}

.tl-chapters {
  position: relative;
  height: 28px;
  margin-bottom: 20px;
}

.tl-chapters span {
  position: absolute;
  top: 0;
  height: 100%;
  padding: 0 8px;
  border-left: 1px solid var(--line-strong);
  font-size: 14px;
  line-height: 28px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tl-chapters em {
  font-style: normal;
}

.tl-chapters b,
.tl-key {
  display: none;
}

.tl-key {
  gap: 8px;
  margin: 16px 0 0;
  padding: 0;
  list-style: none;
  color: var(--muted);
  font-size: 14px;
}

.tl-key b {
  display: inline-block;
  width: 20px;
  color: var(--ink);
}

.tl-body {
  position: relative;
}

.tl-wave {
  display: block;
  width: 100%;
  height: 180px;
}

.tl-wave line {
  stroke: var(--ice);
  stroke-width: 1px;
  stroke-opacity: 0.3;
  vector-effect: non-scaling-stroke;
}

.tl-wave .marked {
  stroke-width: 1.5px;
  stroke-opacity: 1;
  animation: brand-ice var(--glow-ice) ease-in-out infinite;
}

.tl-marks {
  position: relative;
  height: 32px;
  margin-top: 16px;
}

.tl-marks span {
  position: absolute;
  top: 0;
  height: 100%;
  border: solid var(--ice);
  border-width: 0 2px;
  background: var(--soft);
}

.playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 56%;
  width: 2px;
  border-radius: 2px;
  background: var(--ice);
  transition:
    background 0.6s,
    box-shadow 0.6s;
}

.playhead.on {
  background: var(--light);
  animation: brand-light var(--glow-light) ease-in-out infinite;
  box-shadow:
    0 0 10px color-mix(in srgb, var(--light) 70%, transparent),
    0 0 36px color-mix(in srgb, var(--light) 45%, transparent);
}

.section {
  padding-top: 144px;
}

.steps {
  display: grid;
  gap: 16px;
}

.step {
  display: flex;
  flex-direction: column;
  padding: 28px;
  border-radius: var(--radius-panel);
  background: var(--panel);
}

.n {
  font-size: 44px;
  font-weight: var(--weight-display);
  line-height: 1;
  letter-spacing: var(--tracking-display);
}

.step h3 {
  margin: 28px 0 8px;
  font-size: 21px;
  font-weight: var(--weight-strong);
}

.step p {
  margin: 0 0 28px;
  color: var(--muted);
}

.mini {
  margin-top: auto;
  padding: 16px;
  border-radius: var(--radius-button);
  background: var(--night);
  font-size: 14px;
}

.file {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ext {
  font-size: 12px;
  font-weight: var(--weight-strong);
  padding: 2px 4px;
  border-radius: 4px;
  border: 1px solid var(--line-strong);
  color: var(--ice);
}

.fname {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.up {
  --lines: transparent 2px 7px;
  height: 14px;
  margin: 16px 0;
  background: repeating-linear-gradient(90deg, var(--unlit) 0 2px, var(--lines));
}

.up div {
  height: 100%;
  width: 64%;
  background: repeating-linear-gradient(90deg, var(--ice) 0 2px, var(--lines));
}

.kinds {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  color: var(--muted);
}

.picks {
  display: grid;
  gap: 16px;
}

.pick {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 12px;
  align-items: start;
}

.ptext {
  line-height: 1.4;
}

.sheet-file {
  display: flex;
  gap: 12px;
  align-items: center;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
  line-height: 1.4;
}

.thumb {
  width: 34px;
  height: 52px;
  border-radius: 6px;
  flex: none;
}

.apps {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 4px;
  padding-top: 12px;
  text-align: center;
  font-size: 12px;
  color: var(--muted);
}

.apps i {
  display: block;
  width: 44px;
  height: 44px;
  margin: 0 auto 4px;
  border-radius: var(--radius-panel);
  background: var(--panel);
  border: 1px solid var(--line);
}

.apps i.more {
  background:
    radial-gradient(circle, var(--muted) 2px, transparent 2.5px) 3px 50% / 12px 12px repeat-x,
    var(--panel);
}

.kinds-grid {
  display: grid;
  gap: 56px;
  align-items: center;
}

.kinds-body {
  margin-top: 24px;
}

.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  max-width: 520px;
}

.pair figure {
  margin: 0;
}

.pair figcaption {
  margin-top: 16px;
  color: var(--muted);
  font-size: 15px;
}

.pair figcaption b {
  display: block;
  color: var(--ink);
  font-size: 16px;
}

.rules {
  display: grid;
  gap: 0 56px;
  margin: 0;
}

.rules div {
  padding: 24px 0;
  border-top: 1px solid var(--line);
}

.rules dt {
  font-size: 18px;
  font-weight: var(--weight-strong);
  margin-bottom: 4px;
}

.rules dd {
  margin: 0;
  color: var(--muted);
}

.fine {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 16px;
}

.fine li {
  padding: 24px;
  border-radius: var(--radius-panel);
  background: var(--panel);
  color: var(--muted);
}

.fine b {
  color: var(--ink);
}

.end {
  display: grid;
  gap: 64px;
  padding-top: 160px;
  padding-bottom: 120px;
  align-items: center;
}

.small-display {
  margin-bottom: 36px;
  font-size: clamp(2.5rem, 5vw, 4rem);
}

.end-lines {
  position: relative;
  height: 280px;
  margin: 0 calc(-1 * var(--gutter));
}

.foot {
  border-top: 1px solid var(--line);
  padding: 40px 0 56px;
  color: var(--muted);
  font-size: 15px;
}

.foot p {
  margin: 0 0 8px;
}

.foot b {
  color: var(--ink);
}

.foot a {
  color: var(--ice);
  text-underline-offset: 3px;
}

.foot a:hover {
  color: #fff;
}

.foot nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0 24px;
  margin-top: 12px;
}

.foot nav a {
  line-height: 44px;
}

@media (min-width: 760px) {
  .rules {
    grid-template-columns: 1fr 1fr;
  }

  .fine {
    grid-template-columns: repeat(3, 1fr);
  }
}

@media (min-width: 960px) {
  .hero {
    grid-template-columns: 1.1fr 1fr;
    padding-top: 56px;
    padding-bottom: 120px;
  }

  .stage {
    width: 100%;
  }

  .stage-lines {
    right: min(-1 * var(--gutter), (1160px - 100vw) / 2 - var(--gutter));
    left: 0;
  }

  .steps {
    grid-template-columns: repeat(3, 1fr);
  }

  .band-head,
  .split {
    grid-template-columns: 1.2fr 1fr;
  }

  .kinds-grid,
  .end {
    grid-template-columns: 1fr 1fr;
  }

  .pair {
    margin-left: auto;
  }

  .end-lines {
    height: 420px;
    margin: 0 min(-1 * var(--gutter), (1160px - 100vw) / 2 - var(--gutter)) 0 0;
  }
}

@media (min-width: 1160px) {
  .stage {
    height: 620px;
  }

  .stage-phone {
    right: 24px;
    top: 58px;
    width: 250px;
  }

  .card {
    left: 14px;
    bottom: 72px;
    width: 230px;
  }
}

@media (max-width: 700px) {
  .tl-chapters em {
    display: none;
  }

  .tl-chapters b {
    display: inline;
    color: var(--ink);
  }

  .tl-key {
    display: grid;
  }
}

@media (max-width: 560px) {
  .day {
    display: none;
  }

  .pair {
    gap: 12px;
  }

  .timeline {
    padding: 16px;
  }

  .tl-wave line:not(:nth-child(3n)) {
    display: none;
  }
}
</style>

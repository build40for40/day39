<script setup lang="ts">
import { PALETTE } from "@day39/core";
import Logo from "../components/Logo.vue";
import PhoneClip from "../components/landing/PhoneClip.vue";
import { go } from "../router.ts";

const studio = () => go("/studio");

// The made-up episode the page shows off. Same lines as the sample used to test the editor.
const SHOW = "Transfer Window Talk";
const QUOTE = "Every club falls in love with a player at exactly the wrong moment.";

// A waveform for the timeline band: 180 bars, the same every load.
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
  { from: 18, to: 24, colour: 0 },
  { from: 31, to: 36, colour: 1 },
  { from: 52, to: 60, colour: 2 },
  { from: 66, to: 70, colour: 3 },
  { from: 75, to: 80, colour: 4 },
];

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
  <div class="landing">
    <header class="bar">
      <div class="w bar-in">
        <a class="mark" href="/day39/" @click.prevent="go('/')"><Logo /> Soundbite</a>
        <span class="cap day">Day 39 of 40 for 40</span>
        <button class="light" @click="studio">Open the studio</button>
      </div>
    </header>

    <section class="hero w">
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
        <p class="cap meta">Audio or video · Up to 10 GB · Built live in a day</p>
      </div>

      <div class="stage" aria-label="A clip and a quote card made from one episode">
        <div class="stage-phone">
          <PhoneClip kind="video" :colour="PALETTE[0]" :show="SHOW" title="Selling the star" :quote="QUOTE" />
        </div>
        <figure class="card" :style="{ background: PALETTE[1] }">
          <span class="q">“</span>
          <p>Sell the player everyone wants, and buy the one nobody has noticed.</p>
          <figcaption>{{ SHOW }} · The sporting director's job</figcaption>
        </figure>
        <div class="chip chip-a"><span class="cap">Chapter 3</span> 0:23 The sporting director's job</div>
        <div class="chip chip-b"><span class="dot" /> 15 highlights found</div>
      </div>
    </section>

    <section class="band" aria-labelledby="map">
      <div class="w">
        <div class="band-head">
          <h2 id="map" class="h2">Every episode, <span>mapped.</span></h2>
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
              >{{ c.title }}</span
            >
          </div>
          <svg class="tl-wave" viewBox="0 0 900 100" preserveAspectRatio="none">
            <rect v-for="(h, i) in wave" :key="i" :x="i * 5" :y="50 - h * 46" width="3" :height="h * 92" rx="1.5" />
          </svg>
          <div class="tl-marks">
            <span
              v-for="m in marks"
              :key="m.from"
              :style="{ left: `${m.from}%`, width: `${m.to - m.from}%`, '--c': PALETTE[m.colour] }"
            />
          </div>
          <div class="playhead" />
        </div>
      </div>
    </section>

    <section id="how" class="w section" aria-labelledby="how-title">
      <p class="cap label">How it works</p>
      <div class="split">
        <h2 id="how-title" class="h2">Upload it. Claude listens. <span>You post.</span></h2>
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
              <span class="thumb" :style="{ background: PALETTE[2] }" />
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
        <h2 id="kinds-title" class="h2">Filmed it? <span>Clips with your faces.</span> Didn't? <span>Audiograms.</span></h2>
        <p class="body kinds-body">
          A video episode gives clips of the video itself with captions underneath. An audio-only show gets a moving waveform instead. Both carry the same
          captions, timed to the word.
        </p>
      </div>
      <div class="pair">
        <figure>
          <div class="pair-phone"><PhoneClip kind="video" :colour="PALETTE[3]" :show="SHOW" title="Selling the star" :quote="QUOTE" :pace="1000" /></div>
          <figcaption><b>Video in</b> The video, full width, captions below.</figcaption>
        </figure>
        <figure>
          <div class="pair-phone">
            <PhoneClip
              kind="audio"
              :colour="PALETTE[4]"
              :show="SHOW"
              title="The sporting director's job"
              quote="Sell the player everyone wants, and buy the one nobody has noticed."
              :pace="1000"
            />
          </div>
          <figcaption><b>Audio in</b> An audiogram that moves with the voice.</figcaption>
        </figure>
      </div>
    </section>

    <section class="w section" aria-labelledby="get-title">
      <p class="cap label">What you get</p>
      <div class="split">
        <h2 id="get-title" class="h2">Everything an episode needs <span>to travel.</span></h2>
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
      <h2 id="fine-title" class="h2 narrow">You press post. <span>Always.</span></h2>
      <ul class="fine">
        <li><b>Nothing is posted for you.</b> Sharing opens your phone's share sheet, so you pick the app and write the caption.</li>
        <li>
          <b>Two services help.</b> Your episode goes to AssemblyAI to be transcribed, and the transcript to Claude to find chapters and highlights.
        </li>
        <li><b>Clips are made in your browser,</b> in real time. A 30 second clip takes 30 seconds, so keep the tab open while it records.</li>
      </ul>
    </section>

    <section class="w end">
      <h2 class="display small-display">Got an episode out <span>this week?</span></h2>
      <button class="primary big" @click="studio">Upload it</button>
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
  font-size: 16px;
  overflow-x: clip;
}

.w {
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 0 24px;
}

.bar {
  position: sticky;
  top: 0;
  z-index: 10;
  background: rgba(11, 11, 12, 0.72);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--line);
}

.bar-in {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 64px;
}

.mark {
  display: flex;
  align-items: center;
  gap: 9px;
  text-decoration: none;
  font-weight: 800;
  font-stretch: 115%;
  font-size: 17px;
  letter-spacing: -0.01em;
}

.day {
  color: var(--muted);
}

.big {
  padding: 13px 24px;
  font-size: 15px;
}

a.button {
  display: inline-block;
  text-decoration: none;
}

a.button:hover {
  background: var(--soft);
}

.label {
  color: var(--accent);
  margin: 0 0 18px;
}

.display {
  font-family: var(--display);
  font-weight: 800;
  font-stretch: 118%;
  font-size: clamp(2.8rem, 6.6vw, 5.4rem);
  line-height: 0.98;
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.display span,
.h2 span {
  color: var(--faint);
}

.hero {
  display: grid;
  gap: 56px;
  padding-top: 72px;
  padding-bottom: 96px;
  align-items: center;
}

.lede {
  margin: 26px 0 0;
  max-width: 34rem;
  color: var(--muted);
  font-size: 18px;
  line-height: 1.55;
}

.ctas {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 34px;
}

.meta {
  margin: 26px 0 0;
  color: var(--faint);
}

/* The hero's product shot: a phone playing a clip, a quote card leaning on it, two labels. */
.stage {
  position: relative;
  width: min(100%, 480px);
  margin: 0 auto;
  aspect-ratio: 1 / 1.08;
}

.stage-phone {
  position: absolute;
  right: 6%;
  top: 0;
  width: 50%;
}

.card {
  position: absolute;
  left: 0;
  bottom: 6%;
  width: 52%;
  aspect-ratio: 1;
  margin: 0;
  padding: 7%;
  border-radius: 14px;
  color: #fff;
  display: flex;
  flex-direction: column;
  rotate: -5deg;
  box-shadow: 0 30px 60px -20px rgba(0, 0, 0, 0.85);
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
  font-size: 4.2cqi;
  opacity: 0.8;
}

.chip {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 999px;
  background: rgba(28, 28, 31, 0.86);
  backdrop-filter: blur(10px);
  border: 1px solid var(--line-strong);
  font-size: 13px;
  white-space: nowrap;
  box-shadow: 0 14px 30px -12px rgba(0, 0, 0, 0.7);
}

.chip .cap {
  color: var(--accent);
}

.chip-a {
  left: 2%;
  top: 14%;
}

.chip-b {
  right: 0;
  bottom: 2%;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ok);
}

/* The timeline band. */
.band {
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  background: linear-gradient(180deg, #101012, var(--bg));
  padding: 80px 0;
}

.band-head,
.split {
  display: grid;
  gap: 18px 56px;
  align-items: end;
  margin-bottom: 44px;
}

.h2 {
  font-family: var(--display);
  font-weight: 800;
  font-stretch: 112%;
  font-size: clamp(2rem, 4.4vw, 3.4rem);
  line-height: 1.02;
  letter-spacing: -0.03em;
  text-wrap: balance;
}

.narrow {
  max-width: 14ch;
  margin-bottom: 36px;
}

.body {
  margin: 0;
  color: var(--muted);
  font-size: 17px;
  max-width: 34rem;
}

.timeline {
  position: relative;
  padding: 16px;
  border-radius: 18px;
  background: var(--panel);
  border: 1px solid var(--line);
  overflow: hidden;
}

.tl-chapters {
  position: relative;
  height: 30px;
}

.tl-chapters span {
  position: absolute;
  top: 0;
  height: 26px;
  padding: 0 10px;
  display: flex;
  align-items: center;
  border-left: 2px solid var(--line-strong);
  background: rgba(255, 255, 255, 0.03);
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tl-wave {
  display: block;
  width: 100%;
  height: 110px;
  margin: 8px 0;
  fill: rgba(242, 240, 234, 0.22);
}

.tl-marks {
  position: relative;
  height: 30px;
}

.tl-marks span {
  position: absolute;
  top: 0;
  height: 100%;
  border-radius: 6px;
  background: var(--c);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
}

.playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--accent);
  left: 16px;
  animation: play 16s linear infinite;
}

.playhead::before {
  content: "";
  position: absolute;
  top: 0;
  left: -5px;
  width: 12px;
  height: 12px;
  border-radius: 0 0 6px 6px;
  background: var(--accent);
}

@keyframes play {
  to {
    left: calc(100% - 18px);
  }
}

.section {
  padding-top: 112px;
}

/* How it works. */
.steps {
  display: grid;
  gap: 16px;
}

.step {
  display: flex;
  flex-direction: column;
  padding: 28px;
  border-radius: 24px;
  background: var(--panel);
  border: 1px solid var(--line);
}

.n {
  font-family: var(--mono);
  color: var(--accent);
  font-size: 13px;
}

.step h3 {
  margin: 14px 0 10px;
  font-size: 24px;
  font-stretch: 108%;
  font-weight: 750;
}

.step p {
  margin: 0 0 24px;
  color: var(--muted);
}

.mini {
  margin-top: auto;
  padding: 16px;
  border-radius: 14px;
  background: var(--bg);
  border: 1px solid var(--line);
  font-size: 13px;
}

.file {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ext {
  font-family: var(--mono);
  font-size: 10px;
  padding: 4px 6px;
  border-radius: 5px;
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 500;
}

.fname {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.up {
  height: 4px;
  margin: 14px 0;
  border-radius: 99px;
  background: var(--soft);
  overflow: hidden;
}

.up div {
  height: 100%;
  width: 64%;
  background: var(--ink);
}

.kinds {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.kinds span {
  font-family: var(--mono);
  font-size: 11px;
  padding: 3px 8px;
  border-radius: 99px;
  border: 1px solid var(--line-strong);
  color: var(--muted);
}

.picks {
  display: grid;
  gap: 2px;
  padding: 6px;
}

.pick {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 10px;
  align-items: start;
  padding: 9px 10px;
  border-radius: 9px;
}

.pick:nth-child(2) {
  background: var(--raised);
}

.ptext {
  line-height: 1.35;
}

.score {
  color: var(--ok);
}

.sheet-file {
  display: flex;
  gap: 12px;
  align-items: center;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
  line-height: 1.35;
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
  gap: 6px;
  padding-top: 14px;
  text-align: center;
  font-size: 11px;
  color: var(--muted);
}

.apps i {
  display: block;
  width: 44px;
  height: 44px;
  margin: 0 auto 6px;
  border-radius: 12px;
  background: var(--raised);
  border: 1px solid var(--line);
}

.apps i.more {
  background:
    radial-gradient(circle, var(--muted) 2px, transparent 2.5px) 10px 50% / 12px 12px repeat-x,
    var(--raised);
}

/* Audio or video. */
.kinds-grid {
  display: grid;
  gap: 48px;
  align-items: center;
}

.kinds-body {
  margin-top: 24px;
}

.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  max-width: 520px;
}

.pair figure {
  margin: 0;
}

.pair-phone {
  max-width: 280px;
}

.pair figcaption {
  margin-top: 16px;
  color: var(--muted);
  font-size: 14px;
}

.pair figcaption b {
  display: block;
  color: var(--ink);
  font-size: 16px;
}

/* What you get. */
.rules {
  display: grid;
  gap: 0 56px;
  margin: 0;
}

.rules div {
  padding: 22px 0;
  border-top: 1px solid var(--line);
}

.rules dt {
  font-size: 19px;
  font-weight: 700;
  margin-bottom: 6px;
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
  padding: 22px 24px;
  border-radius: 18px;
  background: var(--panel);
  border: 1px solid var(--line);
  color: var(--muted);
}

.fine b {
  color: var(--ink);
}

.end {
  padding-top: 140px;
  padding-bottom: 140px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 32px;
}

.small-display {
  font-size: clamp(2.4rem, 5.6vw, 4.6rem);
}

.foot {
  border-top: 1px solid var(--line);
  padding: 36px 0 56px;
  color: var(--muted);
  font-size: 14px;
}

.foot p {
  margin: 0 0 10px;
}

.foot b {
  color: var(--ink);
}

.foot nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin-top: 16px;
}

@media (min-width: 760px) {
  .steps {
    grid-template-columns: repeat(3, 1fr);
  }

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
    padding-top: 96px;
    padding-bottom: 120px;
  }

  .band-head,
  .split {
    grid-template-columns: 1.2fr 1fr;
  }

  .kinds-grid {
    grid-template-columns: 1fr 1fr;
  }

  .pair {
    margin-left: auto;
  }
}

@media (max-width: 560px) {
  .day {
    display: none;
  }

  .pair {
    gap: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .playhead {
    animation: none;
    left: 38%;
  }
}
</style>

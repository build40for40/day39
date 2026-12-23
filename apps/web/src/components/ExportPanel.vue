<script setup lang="ts">
import { highlightsCsv, transcriptSrt, transcriptText, transcriptVtt, youtubeChapters } from "@day39/core";
import { computed, ref } from "vue";
import { useEditor } from "../lib/editor.ts";
import { slug } from "../lib/format.ts";
import { canClip, type ClipLayout } from "../lib/render.ts";
import { download, downloadText, zipFiles } from "../lib/share.ts";

const editor = useEditor();
const busy = ref("");
const withClips = ref(false);

const name = computed(() => slug(editor.episode.value?.title ?? "episode"));
const words = computed(() => editor.words.value);
const chapterTitle = (ms: number) => editor.chapterAt(ms)?.title ?? "";
const clippable = computed(() => editor.highlights.value.filter((h) => canClip(h.startMs, h.endMs)));
/** The layout recorded for clips not made yet: the video itself when there is one. */
const main = computed<ClipLayout>(() => (editor.episode.value?.mediaKind === "video" ? "video" : "audiogram"));
const LAYOUTS: ClipLayout[] = ["video", "audiogram"];
const missingClips = computed(() => clippable.value.filter((h) => !editor.hasFreshClip(h, main.value)).length);
const clipSeconds = computed(() =>
  Math.round(clippable.value.filter((h) => !editor.hasFreshClip(h, main.value)).reduce((t, h) => t + (h.endMs - h.startMs) / 1000 + 1, 0)),
);

const highlightsJson = () =>
  JSON.stringify(
    editor.highlights.value.map((h, i) => ({ number: i + 1, chapter: chapterTitle(h.startMs), ...h })),
    null,
    2,
  );

async function everything() {
  const files: Record<string, string | Blob> = {
    "transcript.srt": transcriptSrt(words.value),
    "transcript.vtt": transcriptVtt(words.value),
    "transcript.txt": transcriptText(words.value),
    "chapters.txt": youtubeChapters(editor.chapters.value),
    "highlights.csv": highlightsCsv(editor.highlights.value, chapterTitle),
    "highlights.json": highlightsJson(),
  };
  const list = editor.highlights.value;
  for (const [i, h] of list.entries()) {
    const n = String(i + 1).padStart(2, "0");
    busy.value = `Drawing card ${i + 1} of ${list.length}`;
    files[`cards/${n}.png`] = await editor.card(h);
  }
  for (const [i, h] of list.entries()) {
    if (!canClip(h.startMs, h.endMs)) continue;
    for (const layout of LAYOUTS) {
      if (!editor.hasFreshClip(h, layout) && !(withClips.value && layout === main.value)) continue;
      busy.value = `Recording clip ${i + 1} of ${list.length}. Keep this tab open.`;
      const clip = await editor.clip(h, layout);
      if (clip) files[`clips/${String(i + 1).padStart(2, "0")}-${layout}.${clip.ext}`] = clip.blob;
    }
  }
  busy.value = "Zipping";
  download(await zipFiles(files), `${name.value}.zip`);
  busy.value = "";
}

async function cards() {
  busy.value = "Drawing cards";
  const files: Record<string, Blob> = {};
  for (const [i, h] of editor.highlights.value.entries()) files[`${String(i + 1).padStart(2, "0")}.png`] = await editor.card(h);
  download(await zipFiles(files), `${name.value}-cards.zip`);
  busy.value = "";
}
</script>

<template>
  <div class="export">
    <section>
      <h3>Transcript</h3>
      <div class="row">
        <button class="small" :disabled="!words.length" @click="downloadText(transcriptSrt(words), `${name}.srt`)">Subtitles (SRT)</button>
        <button class="small" :disabled="!words.length" @click="downloadText(transcriptVtt(words), `${name}.vtt`, 'text/vtt')">Subtitles (VTT)</button>
        <button class="small" :disabled="!words.length" @click="downloadText(transcriptText(words), `${name}.txt`)">Text</button>
      </div>
    </section>
    <section>
      <h3>Chapters</h3>
      <p class="small muted">In the format YouTube reads from a video's description, starting at 0:00.</p>
      <div class="row">
        <button class="small" :disabled="!editor.chapters.value.length" @click="downloadText(youtubeChapters(editor.chapters.value), `${name}-chapters.txt`)">
          Chapters (text)
        </button>
      </div>
    </section>
    <section>
      <h3>Highlights</h3>
      <div class="row">
        <button class="small" :disabled="!editor.highlights.value.length" @click="downloadText(highlightsCsv(editor.highlights.value, chapterTitle), `${name}-highlights.csv`, 'text/csv')">
          List (CSV)
        </button>
        <button class="small" :disabled="!editor.highlights.value.length" @click="downloadText(highlightsJson(), `${name}-highlights.json`, 'application/json')">
          List (JSON)
        </button>
        <button class="small" :disabled="!editor.highlights.value.length || !!busy" @click="cards">All cards (ZIP)</button>
      </div>
    </section>
    <section>
      <h3>Everything</h3>
      <p class="small muted">Transcript, chapters, the highlight list, every card, and the clips you've already made.</p>
      <label v-if="missingClips" class="row small">
        <input v-model="withClips" type="checkbox" />
        Also record the {{ missingClips }} clips not made yet (about {{ Math.ceil(clipSeconds / 60) }} min, in this tab)
      </label>
      <div class="row">
        <button class="small primary" :disabled="!words.length || !!busy" @click="everything">Download everything (ZIP)</button>
        <a class="small link" :href="editor.src" download>Original file</a>
      </div>
      <p v-if="busy" class="small">{{ busy }}</p>
    </section>
    <section class="social">
      <h3>Posting to social media</h3>
      <p class="small muted">
        On a phone, each highlight's Share button opens the share sheet, so a clip or card goes straight to Instagram, TikTok, LinkedIn, WhatsApp or X with
        its caption. Posting from here without your phone needs each platform's approval, so it isn't built yet.
      </p>
    </section>
  </div>
</template>

<style scoped>
.export {
  display: grid;
  gap: 16px;
}

section {
  display: grid;
  gap: 8px;
}

section + section {
  padding-top: 16px;
  border-top: 1px solid var(--line);
}

h3 {
  font-size: 14px;
  font-weight: var(--weight-strong);
}

p {
  margin: 0;
}

.row {
  flex-wrap: wrap;
}

.link {
  color: var(--ice);
  text-underline-offset: 3px;
}

.link:hover {
  color: var(--white);
}
</style>

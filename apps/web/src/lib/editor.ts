import { subtitles, type Caption, type Chapter, type EpisodeDetail, type Highlight, type Word } from "@day39/core";
import { computed, inject, provide, reactive, ref, shallowRef, type InjectionKey } from "vue";
import { api, mediaUrl } from "../api.ts";
import { isWorking } from "./format.ts";
import { cardBlob, recordClip } from "./render.ts";

export interface Clip {
  key: string;
  blob: Blob;
  ext: string;
}

export function createEditor(id: string) {
  const detail = ref<EpisodeDetail | null>(null);
  const words = shallowRef<Word[]>([]);
  const captions = shallowRef<Caption[]>([]);
  const error = ref("");
  /** Where the player is, in ms. */
  const currentMs = ref(0);
  /** The player's own reading of the duration, before the transcript gives one. */
  const playerDurationMs = ref(0);
  const selectedId = ref<string | null>(null);
  /** A stretch picked on the timeline or in the transcript, not yet made into a highlight. */
  const pending = ref<{ startMs: number; endMs: number } | null>(null);
  const clips = reactive(new Map<string, Clip>());
  const rendering = reactive(new Map<string, number>());

  const episode = computed(() => detail.value?.episode ?? null);
  const highlights = computed(() => [...(detail.value?.highlights ?? [])].sort((a, b) => a.startMs - b.startMs));
  const chapters = computed(() => detail.value?.chapters ?? []);
  const durationMs = computed(() => episode.value?.durationMs || playerDurationMs.value || 0);
  const selected = computed(() => highlights.value.find((h) => h.id === selectedId.value) ?? null);
  const src = mediaUrl(id);

  let seekTo: (ms: number, playUntil?: number) => void = () => undefined;

  async function load() {
    try {
      detail.value = await api.episode(id);
      if (!words.value.length && detail.value.episode.status === "ready") {
        const t = await api.transcript(id);
        words.value = t.words;
        captions.value = subtitles(t.words);
      }
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
    }
  }

  let timer: number | undefined;
  async function start() {
    await load();
    timer = window.setInterval(() => episode.value && isWorking(episode.value.status) && load(), 4000);
  }
  const stop = () => clearInterval(timer);

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    error.value = "";
    try {
      return await action();
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      return undefined;
    }
  }

  function putHighlight(h: Highlight) {
    if (!detail.value) return;
    const list = detail.value.highlights.filter((x) => x.id !== h.id);
    detail.value = { ...detail.value, highlights: [...list, h] };
  }

  const chapterAt = (ms: number): Chapter | null => chapters.value.findLast((c) => c.startMs <= ms) ?? chapters.value[0] ?? null;
  const credit = (h: Highlight) => [episode.value?.title, chapterAt(h.startMs)?.title].filter(Boolean).join(" · ");
  const clipKey = (h: Highlight) => [h.startMs, h.endMs, h.colour, chapterAt(h.startMs)?.title, episode.value?.title].join("|");

  const editor = {
    id,
    src,
    detail,
    episode,
    words,
    captions,
    error,
    currentMs,
    playerDurationMs,
    durationMs,
    highlights,
    chapters,
    selectedId,
    selected,
    pending,
    clips,
    rendering,
    start,
    stop,
    load,
    chapterAt,
    credit,

    /** The player registers how to seek it. */
    bindPlayer(fn: typeof seekTo) {
      seekTo = fn;
    },
    seek: (ms: number, playUntil?: number) => seekTo(ms, playUntil),
    select(id: string | null) {
      selectedId.value = id;
      pending.value = null;
    },
    play(h: Highlight) {
      selectedId.value = h.id;
      seekTo(h.startMs, h.endMs);
    },

    rename: (title: string) => run(async () => (detail.value = await api.rename(id, title))),
    retry: () => run(async () => (detail.value = await api.retry(id))),

    async addHighlight(startMs: number, endMs: number) {
      const made = await run(() => api.addHighlight(id, { startMs: Math.round(startMs), endMs: Math.round(endMs) }));
      if (!made) return;
      putHighlight(made.highlight);
      selectedId.value = made.highlight.id;
      pending.value = null;
    },
    async editHighlight(h: Highlight, change: { startMs?: number; endMs?: number; text?: string }) {
      const done = await run(() => api.editHighlight(h.id, change));
      if (done) putHighlight(done.highlight);
    },
    async removeHighlight(h: Highlight) {
      const removed = await run(async () => (await api.removeHighlight(h.id), true));
      if (!removed) return;
      if (detail.value) detail.value = { ...detail.value, highlights: detail.value.highlights.filter((x) => x.id !== h.id) };
      if (selectedId.value === h.id) selectedId.value = null;
      clips.delete(h.id);
    },

    addChapter: (startMs: number) => run(async () => (detail.value = await api.addChapter(id, { startMs: Math.round(startMs), title: "New chapter" }))),
    editChapter: (c: Chapter, change: { startMs?: number; title?: string; summary?: string }) => run(async () => (detail.value = await api.editChapter(c.id, change))),
    removeChapter: (c: Chapter) => run(async () => (detail.value = await api.removeChapter(c.id))),

    card: (h: Highlight) => cardBlob({ text: h.text, credit: credit(h), colour: h.colour }),

    /** The highlight's clip, recorded once and kept until the highlight changes. */
    async clip(h: Highlight): Promise<Clip | null> {
      const key = clipKey(h);
      const cached = clips.get(h.id);
      if (cached?.key === key) return cached;
      if (rendering.has(h.id) || !episode.value) return null;
      rendering.set(h.id, 0);
      try {
        const { blob, ext } = await recordClip(
          {
            mediaUrl: src,
            kind: episode.value.mediaKind,
            startMs: h.startMs,
            endMs: h.endMs,
            words: words.value,
            header: chapterAt(h.startMs)?.title ?? episode.value.title,
            credit: episode.value.title,
            colour: h.colour,
          },
          (f) => rendering.set(h.id, f),
        );
        const clip = { key, blob, ext };
        clips.set(h.id, clip);
        return clip;
      } catch (e) {
        error.value = e instanceof Error ? e.message : String(e);
        return null;
      } finally {
        rendering.delete(h.id);
      }
    },
    hasFreshClip: (h: Highlight) => clips.get(h.id)?.key === clipKey(h),
  };

  provide(KEY, editor);
  return editor;
}

export type Editor = ReturnType<typeof createEditor>;
const KEY: InjectionKey<Editor> = Symbol("editor");
export const useEditor = () => inject(KEY)!;

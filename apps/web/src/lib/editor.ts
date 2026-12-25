import { colourOf, PALETTE, photoIdOf, subtitles, textBetween, type Caption, type Chapter, type EpisodeDetail, type Highlight, type Word } from "@day39/core";
import { computed, inject, provide, reactive, ref, shallowRef, type InjectionKey } from "vue";
import { api, mediaUrl, photoUrl } from "../api.ts";
import { isWorking } from "./format.ts";
import { shrinkPhoto } from "./photo.ts";
import { cardBlob, recordClip, type Background, type ClipInput, type ClipLayout } from "./render.ts";

export interface Clip {
  key: string;
  blob: Blob;
  ext: string;
}

/** What the stage shows: the episode as it is, or the highlight being worked on in one of its layouts. */
export type StageView = "episode" | ClipLayout | "card";

/** The shortest highlight the in and out points allow, as in the studio's trimmer. */
export const MIN_RANGE_MS = 1000;

/** The part of a highlight a preview needs. A stretch not yet saved has no id. */
export interface Preview {
  id: string | null;
  startMs: number;
  endMs: number;
  text: string;
  colour: number;
  background: string | null;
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
  const view = ref<StageView>("episode");
  /** One frame, in ms. MP4 doesn't say its frame rate, so it is measured while the video plays (25 fps until then). */
  const frameMs = ref(40);
  const rate = ref(1);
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
  const credit = (h: Pick<Highlight, "startMs">) => [episode.value?.title, chapterAt(h.startMs)?.title].filter(Boolean).join(" · ");
  /** The highlight to preview: the selected one, else the stretch being picked, else the one under the playhead. */
  const preview = computed<Preview | null>(() => {
    if (selected.value) return selected.value;
    const p = pending.value;
    if (p) return { id: null, ...p, text: textBetween(words.value, p.startMs, p.endMs).text, colour: highlights.value.length % PALETTE.length, background: null };
    return highlights.value.find((h) => h.startMs <= currentMs.value && currentMs.value < h.endMs) ?? null;
  });
  // Kept so the live preview, which draws every frame, reuses one image.
  const photos = new Map<string, HTMLImageElement>();
  function backgroundOf(h: Pick<Preview, "id" | "colour" | "background">): Background {
    const photoId = photoIdOf(h);
    if (!h.id || !photoId) return { colour: colourOf(h), photo: null };
    let photo = photos.get(photoId);
    if (!photo) {
      photo = Object.assign(new Image(), { src: photoUrl(h.id, photoId) });
      photo.addEventListener("error", () => photos.delete(photoId));
      photos.set(photoId, photo);
    }
    return { colour: colourOf(h), photo };
  }
  /** Everything a clip is drawn from, the same for the live preview and the recording. */
  const clipSpec = (h: Preview, layout: ClipLayout): Omit<ClipInput, "mediaUrl"> => ({
    kind: episode.value?.mediaKind ?? "audio",
    layout,
    startMs: h.startMs,
    endMs: h.endMs,
    words: words.value,
    header: chapterAt(h.startMs)?.title ?? episode.value?.title ?? "",
    credit: episode.value?.title ?? "",
    background: backgroundOf(h),
  });
  const clipKey = (h: Highlight, layout: ClipLayout) => [layout, h.startMs, h.endMs, layout === "audiogram" && (h.background ?? h.colour), chapterAt(h.startMs)?.title, episode.value?.title].join("|");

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
    view,
    frameMs,
    rate,
    preview,
    clipSpec,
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
    async editHighlight(h: Highlight, change: { startMs?: number; endMs?: number; text?: string; background?: string }) {
      const done = await run(() => api.editHighlight(h.id, change));
      if (done) putHighlight(done.highlight);
    },
    async setPhoto(h: Highlight, file: File) {
      const done = await run(async () => api.setPhoto(h.id, await shrinkPhoto(file)));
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

    card: (h: Preview) => cardBlob({ text: h.text, credit: credit(h), background: backgroundOf(h) }),

    /** The highlight's clip in one layout, recorded once and kept until the highlight changes. */
    async clip(h: Highlight, layout: ClipLayout): Promise<Clip | null> {
      const key = clipKey(h, layout);
      const slot = `${h.id}|${layout}`;
      const cached = clips.get(slot);
      if (cached?.key === key) return cached;
      if (rendering.has(slot) || !episode.value) return null;
      rendering.set(slot, 0);
      try {
        const { blob, ext } = await recordClip({ mediaUrl: src, ...clipSpec(h, layout) }, (f) => rendering.set(slot, f));
        const clip = { key, blob, ext };
        clips.set(slot, clip);
        return clip;
      } catch (e) {
        error.value = e instanceof Error ? e.message : String(e);
        return null;
      } finally {
        rendering.delete(slot);
      }
    },
    hasFreshClip: (h: Highlight, layout: ClipLayout) => clips.get(`${h.id}|${layout}`)?.key === clipKey(h, layout),

    /** The in and out points work on the selected highlight, else the stretch being picked, else they start a new stretch. */
    range: computed(() => selected.value ?? pending.value),
    async setIn(ms: number) {
      await setPoint("in", ms);
    },
    async setOut(ms: number) {
      await setPoint("out", ms);
    },
  };

  // Setting the in point past the out point moves the out point along, keeping the length, as the studio's trimmer does.
  async function setPoint(edge: "in" | "out", at: number) {
    const end = durationMs.value || Infinity;
    const ms = Math.round(Math.min(Math.max(0, at), end));
    const h = selected.value;
    const r = h ?? pending.value ?? (edge === "in" ? { startMs: ms, endMs: Math.min(ms + 15_000, end) } : { startMs: Math.max(0, ms - 15_000), endMs: ms });
    const length = r.endMs - r.startMs;
    let { startMs, endMs } = r;
    if (edge === "in") {
      startMs = Math.min(ms, end - MIN_RANGE_MS);
      if (endMs - startMs < MIN_RANGE_MS) endMs = Math.min(startMs + length, end);
    } else {
      endMs = Math.max(ms, MIN_RANGE_MS);
      if (endMs - startMs < MIN_RANGE_MS) startMs = Math.max(0, endMs - length);
    }
    if (h) await editor.editHighlight(h, { startMs, endMs });
    else pending.value = { startMs, endMs };
  }

  provide(KEY, editor);
  return editor;
}

export type Editor = ReturnType<typeof createEditor>;
const KEY: InjectionKey<Editor> = Symbol("editor");
export const useEditor = () => inject(KEY)!;

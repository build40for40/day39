// Quote cards and clips, drawn in the browser on a canvas. The layout is
// Archivo Black on a colour or a photo, the same one for a highlight's card and its audiogram. A video clip
// sits on a blurred copy of its own frame instead.
import { buildCaptions, captionAt, MAX_CLIP_MS, MIN_CLIP_MS, needsDarkText, type Word } from "@day39/core";

const FONT = '"Archivo Black"';
const UI_FONT = '"Archivo Variable"';

/** Clips start a moment before the first word and end a moment after the last. */
export const LEAD_IN_MS = 250;
export const LEAD_OUT_MS = 400;

export const canClip = (startMs: number, endMs: number) => endMs - startMs >= MIN_CLIP_MS && endMs - startMs <= MAX_CLIP_MS;

export async function fontsReady() {
  await Promise.all([document.fonts.load(`72px ${FONT}`), document.fonts.load(`36px ${UI_FONT}`), document.fonts.load(`700 36px ${UI_FONT}`)]);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Draws wrapped text and returns the y below its last line. `maxLines` cuts it off with "…". */
function paragraph(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, lineHeight: number, maxLines = Infinity): number {
  let lines = wrap(ctx, text, width);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = lines[maxLines - 1]!.replace(/\s*\S*$/, "") + "…";
  }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}

/** 62px up to 200 characters, then smaller to keep about the same area, down to 36px. */
export function quoteFontSize(text: string): number {
  const n = [...text].length;
  return n <= 200 ? 62 : Math.max(36, Math.floor(62 * Math.sqrt(200 / n)));
}

export interface Background {
  colour: string;
  /** Covers the colour once it has loaded. */
  photo: HTMLImageElement | null;
}

/** Waits for the photo, so an export never goes out with the colour in its place. */
async function photoReady({ photo }: Background) {
  await photo?.decode().catch(() => {
    throw new Error("The background photo couldn't be loaded. Check your connection, or pick another background.");
  });
}

type Ink = (alpha?: number) => string;
const WHITE: Ink = (alpha = 1) => `rgba(255,255,255,${alpha})`;
const BLACK: Ink = (alpha = 1) => `rgba(0,0,0,${alpha})`;

/** Fills the canvas with the colour, or the photo cropped to cover it and dimmed. Returns the text colour that reads on it. */
function drawBackground(ctx: CanvasRenderingContext2D, { colour, photo }: Background, width: number, height: number): Ink {
  if (!photo?.complete || !photo.naturalWidth) {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, width, height);
    return needsDarkText(colour) ? BLACK : WHITE;
  }
  const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
  const w = photo.naturalWidth * scale;
  const h = photo.naturalHeight * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo, (width - w) / 2, (height - h) / 2, w, h);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(0, 0, width, height);
  return WHITE;
}

export interface CardInput {
  text: string;
  credit: string;
  background: Background;
}

/** A 1080x1080 quote card: a big quote mark, the quote, and the credit underneath. */
export async function cardCanvas({ text, credit, background }: CardInput): Promise<HTMLCanvasElement> {
  await Promise.all([fontsReady(), photoReady(background)]);
  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1080 });
  const ctx = canvas.getContext("2d")!;
  const ink = drawBackground(ctx, background, 1080, 1080);
  ctx.textBaseline = "top";

  ctx.fillStyle = ink(0.35);
  ctx.font = `220px ${FONT}`;
  ctx.fillText("“", 70, 40);

  // Ratio of the canvas pixel size to the subtitle-style font size, which measures the line, not the letters.
  const size = Math.round(quoteFontSize(text) * 1.15);
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = ink();
  const lineHeight = Math.round(size * 1.22);
  const lines = wrap(ctx, text, 900);
  const top = Math.max(250, 540 - (lines.length * lineHeight) / 2);
  lines.forEach((l, i) => ctx.fillText(l, 90, top + i * lineHeight));

  ctx.font = `500 32px ${UI_FONT}`;
  ctx.fillStyle = ink(0.8);
  paragraph(ctx, credit, 90, 1080 - 100 - 32, 900, 40, 1);
  return canvas;
}

export const toBlob = (canvas: HTMLCanvasElement, type = "image/png") =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The browser couldn't draw this"))), type));

export const cardBlob = async (input: CardInput) => toBlob(await cardCanvas(input));

/** MP4 where the browser can record it (Chrome, Edge, Safari), WebM otherwise. */
function recordingType(): { mimeType: string; ext: string } {
  const candidates = [
    { mimeType: "video/mp4;codecs=avc1.640028,mp4a.40.2", ext: "mp4" },
    { mimeType: "video/mp4;codecs=avc1,mp4a.40.2", ext: "mp4" },
    { mimeType: "video/mp4", ext: "mp4" },
    { mimeType: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mimeType: "video/webm", ext: "webm" },
  ];
  const found = candidates.find((c) => MediaRecorder.isTypeSupported(c.mimeType));
  if (!found) throw new Error("This browser can't record video. Try Chrome, Edge or Safari.");
  return found;
}

/** Video: the picture, the sound and captions. Audiogram: a waveform, the sound and captions, from either kind of episode. */
export type ClipLayout = "video" | "audiogram";

export interface ClipInput {
  mediaUrl: string;
  kind: "audio" | "video";
  layout: ClipLayout;
  startMs: number;
  endMs: number;
  /** The transcript's words, for the captions. */
  words: Word[];
  header: string;
  credit: string;
  /** Behind an audiogram. A video clip doesn't use it. */
  background: Background;
}

function once(el: HTMLMediaElement, event: string) {
  return new Promise<void>((resolve, reject) => {
    el.addEventListener(event, () => resolve(), { once: true });
    el.addEventListener("error", () => reject(new Error("The episode's media couldn't be read")), { once: true });
  });
}

const FPS = 30;

/**
 * Calls `draw` for every frame until it returns true. The timer runs in a worker because browsers slow down
 * requestAnimationFrame and the page's own timers when the page is covered, in the background or slow to paint.
 * The sound carries on at full speed, so each frame drawn late is an old one repeated in the clip.
 */
function everyFrame(draw: () => boolean): Promise<void> {
  const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${1000 / FPS})`]));
  const timer = new Worker(url);
  return new Promise<void>((resolve, reject) => {
    timer.onmessage = () => {
      try {
        if (draw()) resolve();
      } catch (e) {
        reject(e);
      }
    };
    timer.onerror = () => reject(new Error("The browser couldn't start recording"));
  }).finally(() => {
    timer.terminate();
    URL.revokeObjectURL(url);
  });
}

/**
 * Runs a recorder until its encoder is going, and throws away what it made. A browser's first recording can take
 * a second or two to start its video encoder, and the clip shouldn't be playing yet while it does.
 */
async function warmUp(recorder: MediaRecorder, draw: () => void) {
  let started = false;
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
  recorder.onstart = () => (started = true);
  recorder.start();
  // The encoder only starts once it's given frames.
  await everyFrame(() => {
    draw();
    return started || recorder.state === "inactive";
  });
  recorder.stop();
  await stopped;
}

/**
 * Records a 1080x1920 clip in real time: the media plays silently in a hidden element while each frame is
 * drawn on a canvas and recorded with the audio. A 30 second highlight takes about 30 seconds.
 */
export async function recordClip(input: ClipInput, onProgress: (fraction: number) => void): Promise<{ blob: Blob; ext: string }> {
  await Promise.all([fontsReady(), input.layout === "audiogram" && photoReady(input.background)]);
  const { mimeType, ext } = recordingType();
  const from = Math.max(0, input.startMs - LEAD_IN_MS);
  const to = input.endMs + LEAD_OUT_MS;
  const captions = clipCaptions(input);

  const el = document.createElement(input.kind === "video" ? "video" : "audio");
  el.preload = "auto";
  el.src = input.mediaUrl;
  if (el instanceof HTMLVideoElement) el.playsInline = true;
  await once(el, "loadedmetadata");
  el.currentTime = from / 1000;
  await once(el, "seeked");

  // The audio goes to the recording only, never to the speakers.
  const audio = new AudioContext();
  await audio.resume();
  const source = audio.createMediaElementSource(el);
  const analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  const out = audio.createMediaStreamDestination();
  source.connect(analyser);
  source.connect(out);

  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 });
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(FPS);
  for (const track of out.stream.getAudioTracks()) stream.addTrack(track);
  const options = { mimeType, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 128_000 };
  const recorder = new MediaRecorder(stream, options);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));

  const samples = new Uint8Array(analyser.fftSize);
  const draw = () => {
    const now = el.currentTime * 1000;
    drawClipFrame(ctx, input, el, captionAt(captions, now)?.text ?? "", analyser, samples, (now - from) / (to - from));
    onProgress(Math.min(1, (now - from) / (to - from)));
  };

  // Recording starts once playback has, and pauses while the media buffers, so a clip never holds a frozen frame.
  await warmUp(new MediaRecorder(stream, options), draw);
  await el.play();
  recorder.start(500);
  const stall = () => recorder.state === "recording" && recorder.pause();
  const resume = () => recorder.state === "paused" && recorder.resume();
  el.addEventListener("waiting", stall);
  el.addEventListener("playing", resume);
  await everyFrame(() => {
    draw();
    return el.currentTime * 1000 >= to || el.ended;
  });
  el.pause();
  el.removeEventListener("waiting", stall);
  el.removeEventListener("playing", resume);
  recorder.stop();
  await stopped;
  await audio.close();
  el.removeAttribute("src");
  el.load();
  return { blob: new Blob(chunks, { type: mimeType.split(";")[0] }), ext };
}

/** A clip's captions: four words at a time, from the words inside the highlight. */
export const clipCaptions = (input: Pick<ClipInput, "words" | "startMs" | "endMs">) =>
  buildCaptions(input.words.filter((w) => w.end > input.startMs && w.start < input.endMs));

// The pad blur behind a video clip: the same frame, cropped to fill 9:16, shrunk to a few pixels and stretched back up,
// which blurs it cheaply enough to do every frame, then dimmed so the white text on top stays readable.
let small: HTMLCanvasElement | undefined;
function padBlur(ctx: CanvasRenderingContext2D, video: HTMLVideoElement) {
  small ??= Object.assign(document.createElement("canvas"), { width: 54, height: 96 });
  const s = small.getContext("2d")!;
  // A few pixels over the edges, so the blur has picture to soften there and not the empty canvas.
  const scale = Math.max(62 / video.videoWidth, 104 / video.videoHeight);
  const w = video.videoWidth * scale;
  const h = video.videoHeight * scale;
  s.filter = "blur(1.5px)";
  s.drawImage(video, (54 - w) / 2, (96 - h) / 2, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, 1080, 1920);
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(0, 0, 1080, 1920);
}

/** The tallest a centred video can be with room for a two-line header above it and three lines of captions below. */
const MAX_VIDEO_HEIGHT = 972;

/**
 * One frame of a clip, at 1080x1920. The editor's live preview draws with this too, so what you see is what records.
 * Without an analyser (the preview before any sound has played) the waveform rests at a low, even height.
 */
export function drawClipFrame(
  ctx: CanvasRenderingContext2D,
  input: Omit<ClipInput, "mediaUrl">,
  el: HTMLMediaElement,
  caption: string,
  analyser: AnalyserNode | null,
  samples: Uint8Array<ArrayBuffer>,
  progress: number,
) {
  const W = 1080;
  const video = input.layout === "video" && el instanceof HTMLVideoElement && el.videoWidth ? el : null;
  if (video) padBlur(ctx, video);
  const ink = video ? WHITE : drawBackground(ctx, input.background, W, 1920);
  ctx.textBaseline = "top";

  ctx.font = `500 36px ${UI_FONT}`;
  ctx.fillStyle = ink(0.72);
  paragraph(ctx, input.credit, 80, 150, 920, 44, 1);
  ctx.font = `56px ${FONT}`;
  ctx.fillStyle = ink();
  paragraph(ctx, input.header, 80, 214, 920, 68, 2);

  let captionTop = 1320;
  if (video) {
    // The whole video in the middle of the frame, with the header above and the captions underneath.
    const scale = Math.min(W / video.videoWidth, MAX_VIDEO_HEIGHT / video.videoHeight);
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    const top = Math.round((1920 - h) / 2);
    ctx.drawImage(video, Math.round((W - w) / 2), top, w, h);
    captionTop = top + h + 70;
  } else {
    // An audiogram: a waveform of the audio playing now.
    if (analyser) analyser.getByteTimeDomainData(samples);
    else samples.fill(128);
    const bars = 56;
    const gap = 6;
    const barWidth = (920 - gap * (bars - 1)) / bars;
    const step = Math.floor(samples.length / bars);
    ctx.fillStyle = ink();
    for (let i = 0; i < bars; i++) {
      let peak = 0;
      for (let j = 0; j < step; j++) peak = Math.max(peak, Math.abs(samples[i * step + j]! - 128));
      const height = analyser ? Math.max(8, Math.sqrt(peak / 128) * 360) : 14 + 10 * Math.abs(Math.sin(i * 0.9));
      ctx.fillRect(80 + i * (barWidth + gap), 940 - height / 2, barWidth, height);
    }
  }

  if (caption) {
    ctx.font = `72px ${FONT}`;
    ctx.fillStyle = ink();
    ctx.textAlign = "center";
    paragraph(ctx, caption, W / 2, captionTop, 920, 88, 3);
    ctx.textAlign = "left";
  }

  ctx.fillStyle = ink(0.25);
  ctx.fillRect(80, 1800, 920, 6);
  ctx.fillStyle = ink();
  ctx.fillRect(80, 1800, 920 * Math.min(1, Math.max(0, progress)), 6);
}

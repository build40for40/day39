# Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Editor: player, timeline, transcript]
    R[Canvas + MediaRecorder: cards and clips]
  end
  UI -->|upload in 50 MB parts| API[day39-api Worker]
  API --> R2[(R2: media, transcript.json, photos)]
  API --> D1[(D1: episodes, chapters, highlights)]
  API --> Q[(Queue: day39-pipeline)]
  Q -->|transcribe| AAI([AssemblyAI])
  Q -->|poll every 15 s| AAI
  Q -->|highlights| C1([Claude Sonnet 5.5: chapters + quotes])
  C1 --> C2([Claude Haiku 5.5: stranger review])
  UI -->|Range requests| API
  R -->|reads media + transcript| API
```

## Pieces

- **`apps/web`**: Vite and Vue, as day37. Built to `dist/day39` and served by a static Worker named `day39` at `build40for40.com/day39/*`. Any path that isn't a file gets `index.html`, so `/day39/episode/<id>` works. `/day39/` is the public landing page, and `/day39/studio` (your episodes) and `/day39/episode/<id>` (the editor) sit behind sign-in, which lands you on the studio.
- **`workers/api`**: the `day39-api` Worker at `build40for40.com/day39/api/*`. Routes in `src/index.ts`, sign-in in `src/auth.ts`, the pipeline in `src/pipeline.ts`.
- **`packages/core`**: what both sides need: transcript lines, quote matching, captions and export formats.

## The pipeline

One queue message per step, so no step depends on a request staying open:

1. **transcribe**: starts a transcript with `speaker_labels` and `language_detection`, giving AssemblyAI a signed link to download the media from (`src/media-link.ts`). The link opens that one episode without signing in, for an hour. The Worker doesn't send the file itself because a large one fails with a 413. AssemblyAI can't reach a laptop, so local dev does stream it to AssemblyAI's upload endpoint. No webhook: the next step polls.
2. **poll**: checks the transcript every 15 seconds. When it's done, the words go to R2 as `episodes/<id>/transcript.json`.
3. **highlights**: two Claude calls (`src/highlights.ts`). Claude picks chapters and up to 20 quotes from the numbered lines. Each quote is found word for word in the transcript and timed from the words. A reworded quote is dropped. The review sees only each quote's text. Quotes that don't stand alone are dropped, and the rest are ranked by its score: everything on 7 or more is kept, up to 15, and if that's fewer than 8 the next best fill the gap. What it turns down is logged with its score and reason.

A step that throws marks the episode `failed` with the reason. "Try again" picks up from the first step not finished.

Speaker labels matter even though the editor doesn't show them. Lines split where the speaker changes, so a quote doesn't run from a question into its answer.

## Editing

- A highlight a person makes takes its text from the transcript under it. Retiming one rereads the words, unless someone has typed over the text (`text_edited`).
- A highlight's card and audiogram share a background: its turn in the palette, until a person picks a colour or uploads a photo (`highlights.background`). The browser shrinks a photo to a JPEG first, which also drops its metadata, and it's kept in R2 as `episodes/<id>/photos/<photo id>` until it's replaced or its highlight or episode is deleted. Text turns black on a light colour, and photos are dimmed under white text. Video clips keep their blurred frame.
- Chapters store only their start. Each runs to the next one's start.
- Everything is scoped to the signed-in WorkOS user (`episodes.owner`). There are no organizations or sharing yet.

## Rendering in the browser

Workers can't run ffmpeg, so cards and clips are drawn on a canvas. A clip plays the media silently in a hidden element and records the canvas and the audio with `MediaRecorder`: MP4 in Chrome, Edge and Safari, WebM elsewhere. That's real time, so a 30 second clip takes 30 seconds, and the tab must stay open. A timer in a worker paces the frames, not `requestAnimationFrame`: browsers slow that down when the page is covered or slow to paint while the sound carries on, and the clip then repeats old frames. A throwaway recording first gets the video encoder going, which can take a second or two. Clips are kept in memory until the highlight changes. The editor's Clip view draws its live preview with the same `drawClipFrame` from the episode's own player, so the preview and the download can't drift apart. If long videos turn out too slow or heavy, a Cloudflare Container running ffmpeg is the fallback.

## Limits

- Upload parts are 50 MB (Workers take bodies up to 100 MB), and files up to 2 GB: AssemblyAI downloads up to 5 GB from a link, but its upload endpoint, which local dev uses, stops at 2.2 GB. The API works out each part's exact size from the declared size and refuses any other, so nobody can declare a small file and send a big one.
- Each person gets 5 finished uploads in a rolling 30 days, because we pay for the transcription. They're counted in the `uploads` table, which outlives a deleted episode. Uploads started in the last day hold a place too.
- Episodes of about six hours fit in one Claude call.
- Clips are 3 to 90 seconds. Cards have no limit.

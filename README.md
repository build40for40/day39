# Soundbite · Day 39

A 40 for 40 app: upload a podcast episode, audio or video, and get its chapters, highlight clips and quote cards to edit, download and share. Day 39 of [40 for 40](https://build40for40.com).

AssemblyAI transcribes with speaker labels, one Claude call picks the quotes and a second reviews them, and the cards and clips are rendered in the browser.

## What it does

- **Upload** audio (MP3, M4A, WAV) or video (MP4, MOV), up to 2 GB, in 50 MB parts. Each person gets 5 episodes every 30 days.
- **Transcribe** with AssemblyAI, then Claude Sonnet 5.5 splits the episode into chapters and picks up to 20 quotes. Claude Haiku 5.5 reviews each as a stranger in a feed would, drops any that don't stand alone and ranks the rest, and up to 15 are kept.
- **Edit** on a timeline: drag a highlight's edges (they snap to words), select text in the transcript or drag across the timeline to make a new one, edit or delete any of them. Chapters can be renamed, moved, added and deleted too.
- **Watch or listen** with the transcript as subtitles.
- **Cards and clips**: a 1080x1080 PNG quote card for every highlight, and a 1080x1920 clip: the video with captions for a video episode, an audiogram (waveform and captions) for audio. Cards and audiograms go on any colour you pick or a photo you upload.
- **Download** subtitles (SRT, VTT), the transcript, chapters in YouTube's format, the highlight list (CSV, JSON), every card, or all of it as a ZIP.
- **Share** a card or clip through the phone's share sheet. See [docs/sharing.md](docs/sharing.md) for why there's no direct posting yet.

## Run it locally

Needs Node 22 or later and pnpm 12 (`npx pnpm@12` works if pnpm isn't installed).

```sh
pnpm install
cp workers/api/.dev.vars.example workers/api/.dev.vars   # then add your keys
pnpm dev
```

Open http://localhost:5173/day39/ for the landing page, or http://localhost:5173/day39/studio for the studio itself. `pnpm dev` runs the site (Vite, port 5173) and the API Worker (wrangler, port 8788) together, and applies the database migrations first. The database, file storage and queue all run locally, kept in `.wrangler/state`.

In `workers/api/.dev.vars`:

| Name | What for |
| --- | --- |
| `ASSEMBLYAI_API_KEY` | Transcription. Without it an upload stops at "Transcribing" with a clear message. |
| `ANTHROPIC_API_KEY` | Chapters and highlights. |
| `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`, `WORKOS_COOKIE_PASSWORD` | Sign-in with WorkOS AuthKit, as day35. For local use, the staging client needs `http://localhost:5173/day39/api/auth/callback` as a redirect URI. |
| `DEV_SIGN_IN=1` | While the WorkOS values are empty, signs you in as one local user. Only for your machine. |

Run `pnpm typecheck` and `pnpm test` from the root.

## Deploy

Live at https://build40for40.com/day39/, from the 40 for 40 Cloudflare account. Merging to `main` deploys it (`.github/workflows/ci.yml`), applying the database migrations first. Never deploy by hand.

It uses the D1 database `day39`, the R2 bucket `day39-media` and the queue `day39-pipeline`. The API keys and WorkOS values are GitHub secrets that CI passes to the Worker, and `https://build40for40.com/day39/api/auth/callback` is a redirect URI on the production AuthKit client.

## Licence

[MIT](LICENSE).

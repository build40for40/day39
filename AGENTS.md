# Day 39

Soundbite: an episode in, chapters, highlight clips and quote cards out, all editable. Day 39 of 40 for 40.

See `README.md` to run it and `docs/architecture.md` for how it fits together. Read `brand/guidelines.md` before changing any design or writing anything people will see.

## Layout

A pnpm workspace laid out like day35:

- `apps/web`: the site, Vite and Vue as day37, served by a static Worker named `day39`.
- `workers/api`: the API Worker `day39-api`, with D1 (`day39`), R2 (`day39-media`) and a queue (`day39-pipeline`).
- `brand`: the brand guidelines. `guidelines.md` is the source of truth for how Soundbite looks and sounds, and `tokens.css` has the same values for code. Change them together.
- `packages/core`: transcript logic and export formats shared by both. Pure functions with tests beside them.

## Commands

- `pnpm dev`: the site at http://localhost:5173/day39/ and the API on 8788, with local migrations applied first.
- `pnpm typecheck` and `pnpm test`: across every package.
- `pnpm --filter api types`: regenerate `worker-configuration.d.ts` after changing `workers/api/wrangler.jsonc`.
- Run wrangler against the real account as `pnpm --filter <package> wrangler <args>` (the `40for40` profile). Never npm or yarn, and never a `package-lock.json`.

## Decided

- AI as earlier days: Claude through the Anthropic SDK (not Bedrock). `CLAUDE_MODEL` (Sonnet 5.5) picks, `REVIEW_MODEL` (Haiku 5.5) reviews. AssemblyAI transcribes, with speaker labels.
- Sign-in as day35: WorkOS AuthKit, a sealed session cookie. One user owns their episodes. There are no organizations yet.
- Cards and clips are rendered in the browser. The Worker never runs ffmpeg.
- Sharing is the phone's share sheet. Direct posting waits for a decision (`docs/sharing.md`).
- The brand applies across the landing page, the studio and the episode editor through the `soundbite` class in `brand/tokens.css`. The exported cards and clips keep their own styles until they are restyled.

## Not decided

- Whether sign-in is needed at all for the first version. The team still has to confirm.
- Direct posting to social platforms, and through which service.

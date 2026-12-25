import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import init from "../migrations/0001_init.sql?raw";
import uploads from "../migrations/0002_uploads.sql?raw";
import background from "../migrations/0003_highlight_background.sql?raw";
import { getEpisodeById, startEpisode } from "./db.ts";
import { resumeStep, runStep, type PipelineEnv } from "./pipeline.ts";

const ID = "episode-1";
let proxy: Awaited<ReturnType<typeof getPlatformProxy<PipelineEnv>>>;
let env: PipelineEnv;

beforeAll(async () => {
  proxy = await getPlatformProxy<PipelineEnv>({ persist: false });
  env = {
    ...proxy.env,
    PIPELINE: { send: async () => undefined } as unknown as PipelineEnv["PIPELINE"],
    ASSEMBLYAI_API_KEY: "test",
    WORKOS_COOKIE_PASSWORD: "a-test-secret-that-is-long-enough",
  };
  const statements = (init + uploads + background).replace(/--.*$/gm, "").split(";").filter((s) => s.trim());
  await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
}, 30_000);
afterAll(() => proxy.dispose());
afterEach(() => vi.unstubAllGlobals());

beforeEach(async () => {
  await env.DB.prepare("DELETE FROM episodes").run();
  await startEpisode(env.DB, { id: ID, owner: "someone", title: "Test", media_key: "media", media_type: "video/mp4", media_kind: "video", size_bytes: 5, upload_id: null });
  await env.MEDIA.put("media", "media");
});

function answerWith(answer: (path: string) => unknown) {
  const calls: { path: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    calls.push({ path, body: init.body });
    return Response.json(answer(path));
  });
  return calls;
}

it("gives AssemblyAI a link to the media instead of sending the file", async () => {
  const calls = answerWith(() => ({ id: "transcript-1" }));
  await runStep(env, { episodeId: ID, step: "transcribe", origin: "https://build40for40.com" });
  expect(calls.map((c) => c.path)).toEqual(["/v2/transcript"]);
  expect(JSON.parse(calls[0]!.body as string).audio_url).toMatch(/^https:\/\/build40for40\.com\/day39\/api\/media-links\/episode-1\?expires=\d+&signature=[0-9a-f]{64}$/);
  expect((await getEpisodeById(env.DB, ID))!.assembly_id).toBe("transcript-1");
});

it("uploads the file from a laptop, which AssemblyAI can't reach", async () => {
  const calls = answerWith((path) => (path === "/v2/upload" ? { upload_url: "https://cdn.example/file" } : { id: "transcript-1" }));
  await runStep(env, { episodeId: ID, step: "transcribe", origin: "http://localhost:5173" });
  expect(calls.map((c) => c.path)).toEqual(["/v2/upload", "/v2/transcript"]);
});

it("starts a new transcript on retry when AssemblyAI couldn't make the last one", async () => {
  await env.DB.prepare("UPDATE episodes SET assembly_id = 'transcript-1' WHERE id = ?").bind(ID).run();
  answerWith(() => ({ status: "error", error: "no speech" }));
  await runStep(env, { episodeId: ID, step: "poll" });
  const row = (await getEpisodeById(env.DB, ID))!;
  expect([row.status, row.error]).toEqual(["failed", "AssemblyAI couldn't transcribe this: no speech"]);
  expect(await resumeStep(env, row)).toBe("transcribe");
});

import { EPISODE_WINDOW_DAYS, MAX_EPISODES, MAX_UPLOAD_BYTES, type Highlight } from "@day39/core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import init from "../migrations/0001_init.sql?raw";
import uploads from "../migrations/0002_uploads.sql?raw";
import background from "../migrations/0003_highlight_background.sql?raw";
import worker, { type Env } from "./index.ts";
import { signMediaLink } from "./media-link.ts";

const PART_BYTES = 50 * 1024 * 1024;
let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ persist: false });
  env = { ...proxy.env, PIPELINE: { send: async () => undefined } as unknown as Env["PIPELINE"], DEV_SIGN_IN: "1", WORKOS_API_KEY: undefined };
  const statements = (init + uploads + background).replace(/--.*$/gm, "").split(";").filter((s) => s.trim());
  await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
}, 30_000);
afterAll(() => proxy.dispose());
beforeEach(() => env.DB.batch([env.DB.prepare("DELETE FROM uploads"), env.DB.prepare("DELETE FROM episodes")]));

const call = (method: string, path: string, body?: BodyInit) =>
  worker.fetch(new Request(`http://localhost:5173/day39/api${path}`, { method, body, headers: { Cookie: "day39_dev=1" } }), env);
const create = (size: number) => call("POST", "/episodes", JSON.stringify({ title: "Test", contentType: "audio/mpeg", size }));
const started = async (size: number) => ((await (await create(size)).json()) as { episode: { id: string } }).episode.id;

async function finish(id: string, size: number) {
  const part = await (await call("PUT", `/episodes/${id}/parts/1`, new Uint8Array(size))).json();
  return call("POST", `/episodes/${id}/complete`, JSON.stringify({ parts: [part] }));
}

describe("file size", () => {
  it("refuses a file declared over the limit", async () => {
    expect((await create(MAX_UPLOAD_BYTES + 1)).status).toBe(400);
    expect((await create(MAX_UPLOAD_BYTES)).status).toBe(201);
  });

  it("refuses parts that don't match the declared size", async () => {
    const id = await started(10);
    expect((await call("PUT", `/episodes/${id}/parts/1`, new Uint8Array(11))).status).toBe(413);
    expect((await call("PUT", `/episodes/${id}/parts/1`, new Uint8Array(9))).status).toBe(400);
    expect((await call("PUT", `/episodes/${id}/parts/2`, new Uint8Array(1))).status).toBe(400);
    expect((await finish(id, 10)).status).toBe(200);
  });

  it("won't finish a file with parts missing", async () => {
    const id = await started(PART_BYTES + 5);
    const last = await (await call("PUT", `/episodes/${id}/parts/2`, new Uint8Array(5))).json();
    expect((await call("POST", `/episodes/${id}/complete`, JSON.stringify({ parts: [last] }))).status).toBe(400);
  });
});

describe("media links", () => {
  const SECRET = "a-test-secret-that-is-long-enough";
  const open = (link: string, headers = {}) => worker.fetch(new Request(`https://build40for40.com/day39/api${link}`, { headers }), { ...env, WORKOS_COOKIE_PASSWORD: SECRET });

  it("serve the media without a session, but only when signed", async () => {
    const id = await started(10);
    await finish(id, 10);
    const link = signMediaLink(SECRET, id);
    const whole = await open(link);
    expect([whole.status, (await whole.arrayBuffer()).byteLength]).toEqual([200, 10]);
    const range = await open(link, { Range: "bytes=2-5" });
    expect([range.status, (await range.arrayBuffer()).byteLength]).toEqual([206, 4]);
    expect((await open(`${link}0`)).status).toBe(404);
    expect((await open(`/media-links/${id}`)).status).toBe(404);
    expect((await open(`/episodes/${id}/media`)).status).toBe(401);
  });
});

describe("highlight backgrounds", () => {
  const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const highlightOf = async (response: Response) => ((await response.json()) as { highlight: Highlight }).highlight;
  const photos = async (episodeId: string) => (await env.MEDIA.list({ prefix: `episodes/${episodeId}/photos/` })).objects.length;

  async function highlighted() {
    const episodeId = await started(10);
    const made = await highlightOf(await call("POST", `/episodes/${episodeId}/highlights`, JSON.stringify({ startMs: 0, endMs: 5000, text: "Hello" })));
    return { episodeId, id: made.id, made };
  }

  it("take a colour and keep it when the text changes", async () => {
    const { id, made } = await highlighted();
    expect(made.background).toBeNull();
    expect((await highlightOf(await call("PATCH", `/highlights/${id}`, JSON.stringify({ background: "#ffdc5c" })))).background).toBe("#ffdc5c");
    const edited = await highlightOf(await call("PATCH", `/highlights/${id}`, JSON.stringify({ text: "Changed" })));
    expect([edited.text, edited.background]).toEqual(["Changed", "#ffdc5c"]);
    expect((await call("PATCH", `/highlights/${id}`, JSON.stringify({ background: "photo:someone-elses" }))).status).toBe(400);
  });

  it("take a photo, and keep no photo that's been replaced", async () => {
    const { episodeId, id } = await highlighted();
    expect((await call("GET", `/highlights/${id}/photo`)).status).toBe(404);
    const first = await highlightOf(await call("PUT", `/highlights/${id}/photo`, JPEG));
    const second = await highlightOf(await call("PUT", `/highlights/${id}/photo`, JPEG));
    expect(second.background).toMatch(/^photo:/);
    expect(second.background).not.toBe(first.background);
    const served = await call("GET", `/highlights/${id}/photo`);
    expect([served.headers.get("Content-Type"), (await served.arrayBuffer()).byteLength]).toEqual(["image/jpeg", JPEG.length]);
    expect(await photos(episodeId)).toBe(1);
    await call("PATCH", `/highlights/${id}`, JSON.stringify({ background: "#000000" }));
    expect(await photos(episodeId)).toBe(0);
  });

  it("refuse a file that isn't a JPEG or is too big", async () => {
    const { id } = await highlighted();
    expect((await call("PUT", `/highlights/${id}/photo`, "<svg onload=alert(1)>")).status).toBe(400);
    expect((await call("PUT", `/highlights/${id}/photo`, new Uint8Array(10 * 1024 * 1024 + 1))).status).toBe(413);
  });

  it("lose their photo with the highlight or the episode", async () => {
    const one = await highlighted();
    await call("PUT", `/highlights/${one.id}/photo`, JPEG);
    await call("DELETE", `/highlights/${one.id}`);
    expect(await photos(one.episodeId)).toBe(0);
    const two = await highlighted();
    await call("PUT", `/highlights/${two.id}/photo`, JPEG);
    await call("DELETE", `/episodes/${two.episodeId}`);
    expect(await photos(two.episodeId)).toBe(0);
  });
});

describe("episode allowance", () => {
  it("counts finished uploads, even once deleted", async () => {
    for (let i = 0; i < MAX_EPISODES; i++) {
      const id = await started(10);
      expect((await finish(id, 10)).status).toBe(200);
      expect((await call("DELETE", `/episodes/${id}`)).status).toBe(204);
    }
    expect((await create(10)).status).toBe(429);
  });

  it("lets only the allowance through when uploads start at once", async () => {
    const statuses = await Promise.all(Array.from({ length: MAX_EPISODES + 3 }, async () => (await create(10)).status));
    expect(statuses.filter((s) => s === 201)).toHaveLength(MAX_EPISODES);
  });

  it("won't finish an upload once the allowance is spent", async () => {
    const id = await started(10);
    await spend(MAX_EPISODES, new Date());
    expect((await finish(id, 10)).status).toBe(429);
  });

  it("forgets uploads older than the window", async () => {
    await spend(MAX_EPISODES, new Date(Date.now() - (EPISODE_WINDOW_DAYS * 24 + 1) * 3_600_000));
    expect((await create(10)).status).toBe(201);
  });
});

const spend = (count: number, at: Date) =>
  env.DB.batch(
    Array.from({ length: count }, (_, i) => env.DB.prepare("INSERT INTO uploads (episode_id, owner, created_at) VALUES (?, 'local-user', ?)").bind(`old-${i}`, at.toISOString())),
  );

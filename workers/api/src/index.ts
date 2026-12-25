import { EPISODE_WINDOW_DAYS, MAX_EPISODES, MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL, photoBackground, photoIdOf, textBetween } from "@day39/core";
import { z } from "zod";
import { handleAuth, identify, sameOrigin, signInMode, type AuthEnv, type User } from "./auth.ts";
import { episodeDetail, episodeOf, getChapter, getEpisode, getEpisodeById, getHighlight, highlightFromRow, listEpisodes, newId, nextColour, now, refundUpload, setStatus, spendUpload, startEpisode } from "./db.ts";
import { verifyMediaLink } from "./media-link.ts";
import { loadTranscript, PREFIX, resumeStep, runStep, transcriptKey, type PipelineEnv, type PipelineMessage } from "./pipeline.ts";

export type Env = PipelineEnv & AuthEnv;

/** Upload parts. A Worker takes request bodies up to 100 MB, and R2 wants parts of at least 5 MiB but the last. */
const PART_BYTES = 50 * 1024 * 1024;
/** A highlight a person makes is capped at five minutes, well past what any social platform takes. */
const MAX_HIGHLIGHT_MS = 5 * 60_000;
/** The editor shrinks a background photo before sending it, so a real one is well under this. */
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const photoPrefix = (episodeId: string) => `episodes/${episodeId}/photos/`;

const json = (body: unknown, status = 200) => Response.json(body, { status });
const notFound = () => json({ error: "Not found" }, 404);
const noUploadsLeft = () =>
  json({ error: `You get ${MAX_EPISODES} episodes every ${EPISODE_WINDOW_DAYS} days, counting any still uploading, and you've used them all` }, 429);

/** Every part is full but the last, so the declared size fixes how many there are and how big each one is. */
const partCount = (size: number) => Math.ceil(size / PART_BYTES);
const partSize = (size: number, partNumber: number) => Math.min(PART_BYTES, size - (partNumber - 1) * PART_BYTES);

async function body<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T> | Response> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  return parsed.success ? parsed.data : json({ error: parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ") }, 400);
}

const NewEpisode = z.object({
  title: z.string().trim().min(1).max(200),
  contentType: z.string().regex(/^(audio|video)\//, "must be an audio or video file"),
  size: z.number().int().positive().max(MAX_UPLOAD_BYTES, `is over ${MAX_UPLOAD_LABEL}`),
});
const Complete = z.object({ parts: z.array(z.object({ partNumber: z.number().int().positive(), etag: z.string() })).min(1) });
const EpisodePatch = z.object({ title: z.string().trim().min(1).max(200) });
const ms = z.number().int().nonnegative();
const NewHighlight = z.object({ startMs: ms, endMs: ms, text: z.string().trim().max(2000).optional() });
const HighlightPatch = z.object({ startMs: ms.optional(), endMs: ms.optional(), text: z.string().trim().min(1).max(2000).optional(), background: z.string().regex(/^#[0-9a-f]{6}$/i, "must be a colour like #1f3a93").optional() });
const NewChapter = z.object({ startMs: ms, title: z.string().trim().min(1).max(120), summary: z.string().trim().max(500).default("") });
const ChapterPatch = z.object({ startMs: ms.optional(), title: z.string().trim().min(1).max(120).optional(), summary: z.string().trim().max(500).optional() });

/** Serves the media with Range support, so the player can seek and the browser can cut clips. */
async function media(request: Request, env: Env, key: string): Promise<Response> {
  const range = request.headers.has("Range") ? request.headers : undefined;
  const object = await env.MEDIA.get(key, { range });
  if (!object) return notFound();
  const headers = new Headers({ "Accept-Ranges": "bytes", ETag: object.httpEtag, "Cache-Control": "private, max-age=3600" });
  object.writeHttpMetadata(headers);
  if (range && object.range && "offset" in object.range) {
    const offset = object.range.offset ?? 0;
    const length = object.range.length ?? object.size - offset;
    headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set("Content-Length", String(length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { headers });
}

/** For AssemblyAI, which has no session: the link's signature stands in for one. */
async function linkedMedia(request: Request, env: Env, episodeId: string, params: URLSearchParams): Promise<Response> {
  if (!env.WORKOS_COOKIE_PASSWORD || !verifyMediaLink(env.WORKOS_COOKIE_PASSWORD, episodeId, params)) return notFound();
  const row = await getEpisodeById(env.DB, episodeId);
  return row ? media(request, env, row.media_key) : notFound();
}

async function episodeRoutes(request: Request, env: Env, user: User, route: string): Promise<Response> {
  const { method } = request;
  const db = env.DB;

  if (route === "/episodes" && method === "GET") return json({ episodes: await listEpisodes(db, user.id) });

  if (route === "/episodes" && method === "POST") {
    const input = await body(request, NewEpisode);
    if (input instanceof Response) return input;
    const id = newId();
    const key = `episodes/${id}/media`;
    const upload = await env.MEDIA.createMultipartUpload(key, { httpMetadata: { contentType: input.contentType } });
    const started = await startEpisode(db, {
      id,
      owner: user.id,
      title: input.title,
      media_key: key,
      media_type: input.contentType,
      media_kind: input.contentType.startsWith("video/") ? "video" : "audio",
      size_bytes: input.size,
      upload_id: upload.uploadId,
    });
    if (!started) {
      await upload.abort();
      return noUploadsLeft();
    }
    return json({ episode: episodeOf((await getEpisode(db, user.id, id))!), partBytes: PART_BYTES }, 201);
  }

  const episodeMatch = route.match(/^\/episodes\/([\w-]+)(\/.*)?$/);
  if (episodeMatch) {
    const [, id, rest = ""] = episodeMatch;
    const row = await getEpisode(db, user.id, id!);
    if (!row) return notFound();

    if (rest === "" && method === "GET") return json(await episodeDetail(db, row));

    if (rest === "" && method === "PATCH") {
      const input = await body(request, EpisodePatch);
      if (input instanceof Response) return input;
      await db.prepare("UPDATE episodes SET title = ?, updated_at = ? WHERE id = ?").bind(input.title, now(), row.id).run();
      return json(await episodeDetail(db, (await getEpisode(db, user.id, row.id))!));
    }

    if (rest === "" && method === "DELETE") {
      if (row.upload_id) await env.MEDIA.resumeMultipartUpload(row.media_key, row.upload_id).abort().catch(() => undefined);
      const photos = await env.MEDIA.list({ prefix: photoPrefix(row.id) });
      await env.MEDIA.delete([row.media_key, transcriptKey(row.id), ...photos.objects.map((o) => o.key)]);
      await db.batch([
        db.prepare("DELETE FROM highlights WHERE episode_id = ?").bind(row.id),
        db.prepare("DELETE FROM chapters WHERE episode_id = ?").bind(row.id),
        db.prepare("DELETE FROM episodes WHERE id = ?").bind(row.id),
      ]);
      return new Response(null, { status: 204 });
    }

    const part = rest.match(/^\/parts\/(\d+)$/);
    if (part && method === "PUT") {
      if (row.status !== "uploading" || !row.upload_id) return json({ error: "This upload has already finished" }, 409);
      const partNumber = Number(part[1]);
      if (partNumber < 1 || partNumber > partCount(row.size_bytes)) return json({ error: "That part is past the end of the file" }, 400);
      const bytes = await request.arrayBuffer();
      const expected = partSize(row.size_bytes, partNumber);
      if (bytes.byteLength !== expected) return json({ error: `Part ${partNumber} should be ${expected} bytes` }, bytes.byteLength > expected ? 413 : 400);
      const uploaded = await env.MEDIA.resumeMultipartUpload(row.media_key, row.upload_id).uploadPart(partNumber, bytes);
      return json({ partNumber: uploaded.partNumber, etag: uploaded.etag });
    }

    if (rest === "/complete" && method === "POST") {
      if (row.status !== "uploading" || !row.upload_id) return json({ error: "This upload has already finished" }, 409);
      const input = await body(request, Complete);
      if (input instanceof Response) return input;
      const numbers = new Set(input.parts.map((p) => p.partNumber));
      if (input.parts.length !== partCount(row.size_bytes) || numbers.size !== input.parts.length) return json({ error: "Some of the file is missing" }, 400);
      if (!(await spendUpload(db, user.id, row.id))) return noUploadsLeft();
      try {
        const object = await env.MEDIA.resumeMultipartUpload(row.media_key, row.upload_id).complete(input.parts);
        if (object.size !== row.size_bytes) {
          await env.MEDIA.delete(row.media_key);
          throw new Error(`Uploaded ${object.size} bytes, not ${row.size_bytes}`);
        }
      } catch (error) {
        await refundUpload(db, row.id);
        throw error;
      }
      await setStatus(db, row.id, "queued", { upload_id: null });
      await env.PIPELINE.send({ episodeId: row.id, step: "transcribe", origin: new URL(request.url).origin });
      return json(await episodeDetail(db, (await getEpisode(db, user.id, row.id))!));
    }

    if (rest === "/retry" && method === "POST") {
      if (row.status !== "failed") return json({ error: "Only a failed episode can be tried again" }, 409);
      const step = await resumeStep(env, row);
      await setStatus(db, row.id, step === "highlights" ? "finding_highlights" : "queued", { error: null });
      await env.PIPELINE.send({ episodeId: row.id, step, origin: new URL(request.url).origin });
      return json(await episodeDetail(db, (await getEpisode(db, user.id, row.id))!));
    }

    if (rest === "/media" && (method === "GET" || method === "HEAD")) return media(request, env, row.media_key);

    if (rest === "/transcript" && method === "GET") {
      const transcript = await loadTranscript(env, row.id);
      return transcript ? json(transcript) : notFound();
    }

    if (rest === "/highlights" && method === "POST") {
      const input = await body(request, NewHighlight);
      if (input instanceof Response) return input;
      if (input.endMs <= input.startMs || input.endMs - input.startMs > MAX_HIGHLIGHT_MS) return json({ error: "A highlight runs forwards, for at most five minutes" }, 400);
      const transcript = await loadTranscript(env, row.id);
      const said = transcript ? textBetween(transcript.words, input.startMs, input.endMs) : { text: "", speaker: "" };
      const text = input.text || said.text;
      if (!text) return json({ error: "Nothing is said in that stretch, so give the highlight some text" }, 400);
      const at = now();
      const hid = newId();
      await db
        .prepare(
          "INSERT INTO highlights (id, episode_id, start_ms, end_ms, text, speaker, source, text_edited, colour, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'user', ?, ?, ?, ?)",
        )
        .bind(hid, row.id, input.startMs, input.endMs, text, said.speaker, input.text ? 1 : 0, await nextColour(db, row.id), at, at)
        .run();
      return json({ highlight: highlightFromRow((await getHighlight(db, user.id, hid))!) }, 201);
    }

    if (rest === "/chapters" && method === "POST") {
      const input = await body(request, NewChapter);
      if (input instanceof Response) return input;
      const cid = newId();
      await db.prepare("INSERT INTO chapters (id, episode_id, start_ms, title, summary) VALUES (?, ?, ?, ?, ?)").bind(cid, row.id, input.startMs, input.title, input.summary).run();
      return json(await episodeDetail(db, row), 201);
    }

    return notFound();
  }

  const highlightMatch = route.match(/^\/highlights\/([\w-]+)(\/photo)?$/);
  if (highlightMatch) {
    const h = await getHighlight(db, user.id, highlightMatch[1]!);
    if (!h) return notFound();
    const photoId = photoIdOf(h);
    const photoKey = photoId && photoPrefix(h.episode_id) + photoId;

    if (highlightMatch[2]) {
      if (method === "GET") return photoKey ? media(request, env, photoKey) : notFound();
      if (method !== "PUT") return notFound();
      if (Number(request.headers.get("Content-Length")) > MAX_PHOTO_BYTES) return json({ error: "That photo is over 10 MB" }, 413);
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (bytes.byteLength > MAX_PHOTO_BYTES) return json({ error: "That photo is over 10 MB" }, 413);
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return json({ error: "A background photo has to be a JPEG" }, 400);
      const id = newId();
      await env.MEDIA.put(photoPrefix(h.episode_id) + id, bytes, { httpMetadata: { contentType: "image/jpeg" } });
      await db.prepare("UPDATE highlights SET background = ?, updated_at = ? WHERE id = ?").bind(photoBackground(id), now(), h.id).run();
      if (photoKey) await env.MEDIA.delete(photoKey);
      return json({ highlight: highlightFromRow((await getHighlight(db, user.id, h.id))!) });
    }

    if (method === "DELETE") {
      await db.prepare("DELETE FROM highlights WHERE id = ?").bind(h.id).run();
      if (photoKey) await env.MEDIA.delete(photoKey);
      return new Response(null, { status: 204 });
    }
    if (method === "PATCH") {
      const input = await body(request, HighlightPatch);
      if (input instanceof Response) return input;
      const startMs = input.startMs ?? h.start_ms;
      const endMs = input.endMs ?? h.end_ms;
      if (endMs <= startMs || endMs - startMs > MAX_HIGHLIGHT_MS) return json({ error: "A highlight runs forwards, for at most five minutes" }, 400);
      let text = input.text ?? h.text;
      let speaker = h.speaker;
      const edited = input.text !== undefined || Boolean(h.text_edited);
      // Retiming a highlight nobody has typed over rereads its words from the transcript.
      if (!edited && (startMs !== h.start_ms || endMs !== h.end_ms)) {
        const transcript = await loadTranscript(env, h.episode_id);
        const said = transcript ? textBetween(transcript.words, startMs, endMs) : null;
        if (said?.text) ({ text, speaker } = said);
      }
      await db
        .prepare("UPDATE highlights SET start_ms = ?, end_ms = ?, text = ?, speaker = ?, text_edited = ?, background = ?, updated_at = ? WHERE id = ?")
        .bind(startMs, endMs, text, speaker, edited ? 1 : 0, input.background ?? h.background, now(), h.id)
        .run();
      if (input.background && photoKey) await env.MEDIA.delete(photoKey);
      return json({ highlight: highlightFromRow((await getHighlight(db, user.id, h.id))!) });
    }
    return notFound();
  }

  const chapterMatch = route.match(/^\/chapters\/([\w-]+)$/);
  if (chapterMatch) {
    const c = await getChapter(db, user.id, chapterMatch[1]!);
    if (!c) return notFound();
    if (method === "DELETE") await db.prepare("DELETE FROM chapters WHERE id = ?").bind(c.id).run();
    else if (method === "PATCH") {
      const input = await body(request, ChapterPatch);
      if (input instanceof Response) return input;
      await db
        .prepare("UPDATE chapters SET start_ms = ?, title = ?, summary = ? WHERE id = ?")
        .bind(input.startMs ?? c.start_ms, input.title ?? c.title, input.summary ?? c.summary, c.id)
        .run();
    } else return notFound();
    return json(await episodeDetail(db, (await getEpisode(db, user.id, c.episode_id))!));
  }

  return notFound();
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(PREFIX)) return notFound();
  const route = url.pathname.slice(PREFIX.length) || "/";

  if (route === "/health") return json({ ok: true });
  const link = route.match(/^\/media-links\/([\w-]+)$/);
  if (link && (request.method === "GET" || request.method === "HEAD")) return linkedMedia(request, env, link[1]!, url.searchParams);
  const auth = await handleAuth(request, route, env);
  if (auth) return auth;

  const caller = await identify(request, env);
  if (route === "/me" && request.method === "GET") {
    return caller ? json({ user: caller.user, signIn: signInMode(env, request) }) : json({ user: null, signIn: signInMode(env, request) }, 401);
  }
  if (!caller) return json({ error: "Sign in first" }, 401);
  if (!sameOrigin(request)) return json({ error: "Wrong origin" }, 403);

  const response = await episodeRoutes(request, env, caller.user, route);
  if (caller.setCookie) response.headers.append("Set-Cookie", caller.setCookie);
  return response;
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error("Unhandled", error);
      return json({ error: "Something went wrong on our side" }, 500);
    }
  },
  async queue(batch, env) {
    for (const message of batch.messages) {
      await runStep(env, message.body);
      message.ack();
    }
  },
} satisfies ExportedHandler<Env, PipelineMessage>;

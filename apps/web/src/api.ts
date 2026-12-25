import type { Episode, EpisodeDetail, Highlight, Transcript } from "@day39/core";

export const API = "/day39/api";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(API + path, {
    ...init,
    headers: init.body && typeof init.body === "string" ? { "content-type": "application/json", ...init.headers } : init.headers,
  });
  if (response.status === 204) return undefined as T;
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) throw new ApiError(body?.error ?? `Request failed (${response.status})`, response.status);
  return body as T;
}

const send = (method: string, value?: unknown): RequestInit => ({ method, body: value === undefined ? undefined : JSON.stringify(value) });

export interface Me {
  user: { id: string; email: string; name: string | null } | null;
  signIn: "workos" | "local" | "off";
}

export async function me(): Promise<Me> {
  try {
    const response = await fetch(`${API}/me`);
    if (!response.headers.get("content-type")?.includes("application/json")) return { user: null, signIn: "off" };
    return (await response.json()) as Me;
  } catch {
    return { user: null, signIn: "off" };
  }
}

export async function signOut() {
  const { redirect } = await call<{ redirect: string }>("/auth/logout", send("POST"));
  location.href = redirect;
}

/** A replaced photo has a new id, so the browser never shows the old one from its cache. */
export const photoUrl = (hid: string, photoId: string) => `${API}/highlights/${hid}/photo?id=${photoId}`;
export const mediaUrl = (id: string) => `${API}/episodes/${id}/media`;

export const api = {
  episodes: () => call<{ episodes: Episode[] }>("/episodes"),
  episode: (id: string) => call<EpisodeDetail>(`/episodes/${id}`),
  transcript: (id: string) => call<Transcript>(`/episodes/${id}/transcript`),
  rename: (id: string, title: string) => call<EpisodeDetail>(`/episodes/${id}`, send("PATCH", { title })),
  remove: (id: string) => call<void>(`/episodes/${id}`, send("DELETE")),
  retry: (id: string) => call<EpisodeDetail>(`/episodes/${id}/retry`, send("POST")),

  addHighlight: (id: string, h: { startMs: number; endMs: number; text?: string }) =>
    call<{ highlight: Highlight }>(`/episodes/${id}/highlights`, send("POST", h)),
  editHighlight: (hid: string, h: { startMs?: number; endMs?: number; text?: string; background?: string }) => call<{ highlight: Highlight }>(`/highlights/${hid}`, send("PATCH", h)),
  setPhoto: (hid: string, photo: Blob) => call<{ highlight: Highlight }>(`/highlights/${hid}/photo`, { method: "PUT", body: photo }),
  removeHighlight: (hid: string) => call<void>(`/highlights/${hid}`, send("DELETE")),

  addChapter: (id: string, c: { startMs: number; title: string }) => call<EpisodeDetail>(`/episodes/${id}/chapters`, send("POST", c)),
  editChapter: (cid: string, c: { startMs?: number; title?: string; summary?: string }) => call<EpisodeDetail>(`/chapters/${cid}`, send("PATCH", c)),
  removeChapter: (cid: string) => call<EpisodeDetail>(`/chapters/${cid}`, send("DELETE")),
};

/** PUTs one part with XHR, since fetch can't report upload progress. */
function putPart(url: string, blob: Blob, onProgress: (loaded: number) => void): Promise<{ partNumber: number; etag: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => {
      const body = JSON.parse(xhr.responseText || "{}");
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new ApiError(body.error ?? `Upload failed (${xhr.status})`, xhr.status));
    };
    xhr.onerror = () => reject(new ApiError("The upload lost its connection", 0));
    xhr.send(blob);
  });
}

/** Creates the episode, sends the file in parts, then starts the pipeline. Returns the episode's id. */
export async function upload(file: File, title: string, onProgress: (fraction: number) => void): Promise<string> {
  const contentType = file.type || (/\.(mp4|mov|webm|mkv)$/i.test(file.name) ? "video/mp4" : "audio/mpeg");
  const { episode, partBytes } = await call<{ episode: Episode; partBytes: number }>("/episodes", send("POST", { title, contentType, size: file.size }));
  const parts: { partNumber: number; etag: string }[] = [];
  const count = Math.max(1, Math.ceil(file.size / partBytes));
  for (let i = 0; i < count; i++) {
    const blob = file.slice(i * partBytes, (i + 1) * partBytes);
    const done = i * partBytes;
    parts.push(await putPart(`${API}/episodes/${episode.id}/parts/${i + 1}`, blob, (loaded) => onProgress((done + loaded) / file.size)));
  }
  await call(`/episodes/${episode.id}/complete`, send("POST", { parts }));
  return episode.id;
}

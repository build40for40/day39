// Links that let AssemblyAI download one episode's media without a session, until they expire.
import { createHmac, timingSafeEqual } from "node:crypto";

const LIFETIME_MS = 60 * 60_000;

/** The label keeps these signatures apart from anything else made with the same secret. */
const signatureOf = (secret: string, episodeId: string, expires: string) => createHmac("sha256", secret).update(`media-link:${episodeId}:${expires}`).digest("hex");

export function signMediaLink(secret: string, episodeId: string): string {
  const expires = String(Date.now() + LIFETIME_MS);
  return `/media-links/${episodeId}?${new URLSearchParams({ expires, signature: signatureOf(secret, episodeId, expires) })}`;
}

export function verifyMediaLink(secret: string, episodeId: string, params: URLSearchParams): boolean {
  const expires = params.get("expires") ?? "";
  const given = Buffer.from(params.get("signature") ?? "");
  const expected = Buffer.from(signatureOf(secret, episodeId, expires));
  return given.length === expected.length && timingSafeEqual(given, expected) && Number(expires) > Date.now();
}

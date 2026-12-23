import { strToU8, zip } from "fflate";

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const downloadText = (text: string, name: string, type = "text/plain") => download(new Blob([text], { type: `${type};charset=utf-8` }), name);

/** Zips files given as text or blobs. Media is already compressed, so it's stored as is. */
export async function zipFiles(files: Record<string, string | Blob>): Promise<Blob> {
  const entries: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
  for (const [name, value] of Object.entries(files)) {
    entries[name] = typeof value === "string" ? [strToU8(value), { level: 6 }] : [new Uint8Array(await value.arrayBuffer()), { level: 0 }];
  }
  return new Promise((resolve, reject) => zip(entries, (err, data) => (err ? reject(err) : resolve(new Blob([data as Uint8Array<ArrayBuffer>], { type: "application/zip" })))));
}

export type ShareResult = "shared" | "cancelled" | "downloaded";

/**
 * Hands the file to the phone's share sheet (Instagram, TikTok, WhatsApp, LinkedIn…) with the caption.
 * Where the browser can't share files, it downloads the file and copies the caption instead.
 */
export async function shareFile(blob: Blob, name: string, caption: string): Promise<ShareResult> {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: caption });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    }
  }
  download(blob, name);
  await navigator.clipboard?.writeText(caption).catch(() => undefined);
  return "downloaded";
}

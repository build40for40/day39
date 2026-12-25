import { toBlob } from "./render.ts";

/** Enough to cover a 1080x1920 audiogram without looking soft. */
const SHORT_SIDE = 1920;

/** A photo as a JPEG no bigger than a background needs. Redrawing it also drops its metadata, such as where it was taken. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("This browser can't open that photo. Try a JPEG or PNG.");
  });
  const scale = Math.min(1, SHORT_SIDE / Math.min(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return toBlob(canvas, "image/jpeg");
}

// What sits behind a highlight's card and audiogram: a colour or a photo.
import { PALETTE, type Highlight } from "./types.ts";

const PHOTO = "photo:";
export const photoBackground = (photoId: string) => PHOTO + photoId;

/** The id of the photo behind a highlight, or null when it's a colour. */
export const photoIdOf = (h: Pick<Highlight, "background">) => (h.background?.startsWith(PHOTO) ? h.background.slice(PHOTO.length) : null);

/** The colour behind a highlight: the one a person chose, else its turn in the palette. */
export const colourOf = (h: Pick<Highlight, "background" | "colour">): string =>
  h.background && !photoIdOf(h) ? h.background : PALETTE[h.colour % PALETTE.length]!;

/** Whether black reads better than white on a "#rrggbb" colour, by WCAG contrast. */
export function needsDarkText(colour: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(colour.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  // Where contrast with white and with black are equal.
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
}

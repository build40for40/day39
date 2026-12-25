import { expect, it } from "vitest";
import { colourOf, needsDarkText, photoBackground, photoIdOf } from "./background.ts";
import { PALETTE } from "./types.ts";

it("uses the chosen colour, else the highlight's turn in the palette", () => {
  expect(colourOf({ background: "#abcdef", colour: 1 })).toBe("#abcdef");
  expect(colourOf({ background: null, colour: PALETTE.length + 1 })).toBe(PALETTE[1]);
});

it("tells a photo from a colour", () => {
  const photo = { background: photoBackground("abc"), colour: 2 };
  expect(photoIdOf(photo)).toBe("abc");
  expect(colourOf(photo)).toBe(PALETTE[2]);
  expect(photoIdOf({ background: "#abcdef" })).toBeNull();
});

it("puts dark text on light colours and white on the palette", () => {
  for (const colour of ["#ffffff", "#FFDC5C", "#cdeaff"]) expect(needsDarkText(colour)).toBe(true);
  for (const colour of ["#000000", ...PALETTE]) expect(needsDarkText(colour)).toBe(false);
});

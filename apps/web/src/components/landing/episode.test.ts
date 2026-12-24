import { describe, expect, it } from "vitest";
import { loudAt, phraseAt, phrases } from "./episode.ts";

const middle = (i: number) => (phrases[i]!.from + phrases[i]!.to) / 2;

describe("the sample recording", () => {
  it("finds the phrase under a point, and the nearest one in a pause", () => {
    expect(phrases.map((_, i) => phraseAt(middle(i)))).toEqual(phrases.map((_, i) => i));
    expect(phraseAt(phrases[1]!.to + 0.001)).toBe(1);
    expect(phraseAt(1)).toBe(phrases.length - 1);
  });

  it("falls quiet between phrases", () => {
    expect(loudAt(middle(2), 1)).toBeGreaterThan(0.1);
    expect(loudAt((phrases[2]!.to + phrases[3]!.from) / 2)).toBeLessThan(0.05);
  });
});

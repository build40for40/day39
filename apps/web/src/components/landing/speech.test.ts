import { expect, test } from "vitest";
import { clock, conversation, loudness, nearest, phrase, sweep } from "./speech.ts";

const phrases = [phrase(0, 1, [1, 1, 1, 4]), phrase(1, 5, [2]), phrase(0, 8, [3, 1, 0, 1])];

test("beats follow each other without overlapping, and a breath leaves a gap", () => {
  const { beats, end } = phrases[0]!;
  beats.slice(1).forEach((b, i) => expect(b.start).toBeGreaterThan(beats[i]!.end));
  expect(end).toBe(beats.at(-1)!.end);
  const [, before, after] = phrases[2]!.beats;
  expect(after!.start - before!.end).toBeGreaterThan(0.3);
});

test("loudness is high in speech and near silent between phrases", () => {
  const level = loudness(phrases, 10, 100);
  const peak = (from: number, to: number) => Math.max(...level.slice(from * 100, to * 100));
  expect(peak(1, 2.5)).toBeGreaterThan(0.6);
  expect(peak(3.5, 4.9)).toBeLessThan(0.05);
});

test("a sweep runs from the first phrase to the last, landing on each on the way", () => {
  expect([0, 0.5, 1].map((s) => nearest(phrases, sweep(phrases, s)))).toEqual([0, 1, 2]);
  expect(sweep(phrases, 0.4)).toBeLessThan(sweep(phrases, 0.5));
});

test("a conversation has loud stretches and silences, the same every time", () => {
  const heights = conversation(240);
  expect(heights).toHaveLength(240);
  expect(Math.max(...heights)).toBeGreaterThan(0.7);
  expect(heights.filter((h) => h < 0.05).length).toBeGreaterThan(5);
  expect(conversation(240)).toEqual(heights);
});

test("clock reads as minutes and seconds", () => expect(clock(76.9)).toBe("1:16"));

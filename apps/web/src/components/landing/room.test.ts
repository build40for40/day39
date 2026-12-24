import { expect, test } from "vitest";
import { clearOf } from "./room.ts";

const words = [{ left: 100, right: 300, top: 50, bottom: 100 }];

test("lines stop short of words above, below and across them, and are free elsewhere", () => {
  expect(clearOf(words, 200, 400, 20)).toEqual({ up: 280, down: Infinity });
  expect(clearOf(words, 200, 20, 20)).toEqual({ up: Infinity, down: 10 });
  expect(clearOf(words, 200, 80, 20)).toEqual({ up: 0, down: 0 });
  expect(clearOf(words, 900, 400, 20)).toEqual({ up: Infinity, down: Infinity });
});

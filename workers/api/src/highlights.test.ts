import { buildLines, type Word } from "@day39/core";
import { describe, expect, it } from "vitest";
import { applyAnswer, applyReview, buildPrompt, buildReviewPrompt, type Answer } from "./highlights.ts";

const say = (speaker: string, text: string, from: number): Word[] =>
  text.split(" ").map((t, i) => ({ text: t, start: from + i * 500, end: from + i * 500 + 400, speaker }));

const words = [
  ...say("A", "Welcome to the show. Today we talk transfers.", 0),
  ...say("B", "Honestly? I'd have sold him in January. The fans would riot, but the books would balance.", 10_000),
  ...say("A", "Thanks to our sponsor. Buy socks.", 40_000),
];
const lines = buildLines(words);

const answer: Answer = {
  chapters: [
    { title: "Opening", summary: "Hello.", startLine: 1 },
    { title: "Transfers", summary: "Selling.", startLine: 3 },
    { title: "Bad line", summary: "", startLine: 99 },
    { title: "Sponsor", summary: "Socks.", startLine: 6 },
  ],
  quotes: [
    { text: "I'd have sold him in January.", startLine: 4, endLine: 4, reason: "Blunt", score: 8 },
    { text: "The fans would riot, but the books would balance.", startLine: 5, endLine: 5, reason: "Funny", score: 9 },
    { text: "I would have sold him", startLine: 4, endLine: 4, reason: "Reworded", score: 10 },
    { text: "Today we talk transfers.", startLine: 2, endLine: 2, reason: "Weak", score: 5 },
    { text: "sold him in January.", startLine: 4, endLine: 4, reason: "Overlaps", score: 7 },
  ],
};

describe("buildPrompt", () => {
  it("numbers the transcript lines with time and speaker", () => {
    expect(buildPrompt(lines)).toContain("[4] 00:00:10 B: I'd have sold him in January.\n");
  });
});

describe("applyAnswer", () => {
  const { chapters, candidates } = applyAnswer(answer, lines, words);

  it("times chapters from their first line, starting the first at zero and dropping bad lines", () => {
    expect(chapters.map((c) => [c.title, c.startMs])).toEqual([
      ["Opening", 0],
      ["Transfers", 10_000],
      ["Sponsor", 40_000],
    ]);
  });

  it("keeps quotes found word for word, drops low scores, rewordings and overlaps, in episode order", () => {
    expect(candidates.map((c) => c.text)).toEqual(["I'd have sold him in January.", "The fans would riot, but the books would balance."]);
    expect(candidates[0]).toMatchObject({ speaker: "B", startMs: 10_500, endMs: 13_400, score: 8 });
  });

  it("fails when nothing survives", () => {
    expect(() => applyAnswer({ chapters: [], quotes: [answer.quotes[2]!] }, lines, words)).toThrow(/None of the 1 quotes/);
  });
});

describe("applyReview", () => {
  const { candidates } = applyAnswer(answer, lines, words);

  it("shows the reviewer only the quotes' text", () => {
    expect(buildReviewPrompt(candidates)).toContain("[1] I'd have sold him in January.\n[2] The fans");
  });

  it("keeps quotes that stand alone with the review's score", () => {
    const { kept, rejected } = applyReview(
      {
        reviews: [
          { id: 1, standsAlone: false, score: 9, reason: "Who is him?" },
          { id: 2, standsAlone: true, score: 8, reason: "Funny" },
          { id: 7, standsAlone: true, score: 10, reason: "No such quote" },
        ],
      },
      candidates,
    );
    expect(kept.map((k) => [k.text, k.score])).toEqual([["The fans would riot, but the books would balance.", 8]]);
    expect(rejected).toEqual([{ text: "I'd have sold him in January.", standsAlone: false, score: 9, reason: "Who is him?" }]);
  });

  it("tops up to 8 with the best of the lower scores, but keeps every quote scoring 7 or more", () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...candidates[0]!, text: `Quote ${i + 1}`, startMs: i * 1000 }));
    const reviewed = (scores: number[]) => applyReview({ reviews: scores.map((score, i) => ({ id: i + 1, standsAlone: true, score, reason: "" })) }, many);

    const few = reviewed([3, 7, 6, 6, 5, 6, 4, 8, 6, 6, 5, 2]);
    expect(few.kept.map((k) => k.score)).toEqual([7, 6, 6, 5, 6, 8, 6, 6]);
    expect(few.rejected.map((r) => r.score)).toEqual([5, 4, 3, 2]);
    expect(reviewed([7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 6]).kept).toHaveLength(10);
  });

  it("fails when the review turns everything down", () => {
    expect(() => applyReview({ reviews: [{ id: 1, standsAlone: false, score: 3, reason: "" }] }, candidates)).toThrow(/turned down all 2/);
  });
});

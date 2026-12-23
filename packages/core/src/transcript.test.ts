import { describe, expect, it } from "vitest";
import { buildCaptions, buildLines, captionAt, matchQuote, subtitles, textBetween, tidyQuote, type Word } from "./transcript.ts";
import { chapterTime, toSrt, youtubeChapters } from "./exports.ts";

const say = (speaker: string, text: string, from: number): Word[] =>
  text.split(" ").map((t, i) => ({ text: t, start: from + i * 500, end: from + i * 500 + 400, speaker }));

const words = [...say("A", "Welcome back. Who should we sell?", 0), ...say("B", "Honestly? I'd have sold him in January, and kept the rest.", 4000)];

describe("buildLines", () => {
  it("starts a line at each sentence end and change of speaker", () => {
    expect(buildLines(words).map((l) => `${l.speaker}: ${l.text}`)).toEqual([
      "A: Welcome back.",
      "A: Who should we sell?",
      "B: Honestly?",
      "B: I'd have sold him in January, and kept the rest.",
    ]);
  });
});

describe("matchQuote", () => {
  const lines = buildLines(words);

  it("times a quote copied word for word, ignoring case and punctuation", () => {
    const match = matchQuote("honestly i'd have sold him in January", 3, 4, lines, words);
    expect(match).not.toBeNull();
    const [first, last] = match!;
    expect(words[first]!.text).toBe("Honestly?");
    expect(words[last]!.text).toBe("January,");
  });

  it("looks a few lines past the end line Claude named", () => {
    expect(matchQuote("I'd have sold him", 1, 1, lines, words)).not.toBeNull();
  });

  it("rejects a reworded quote", () => {
    expect(matchQuote("I would have sold him", 3, 4, lines, words)).toBeNull();
  });

  it("rejects line numbers outside the transcript", () => {
    expect(matchQuote("Welcome back.", 0, 1, lines, words)).toBeNull();
    expect(matchQuote("Welcome back.", 1, 9, lines, words)).toBeNull();
  });
});

describe("tidyQuote", () => {
  it("capitalises and marks a quote that stops mid-sentence", () => {
    expect(tidyQuote("i'd have sold him in January,", "January,")).toBe("I'd have sold him in January…");
    expect(tidyQuote("kept the rest.", "rest.")).toBe("Kept the rest.");
  });
});

describe("textBetween", () => {
  it("reads the words a span covers and who says the first", () => {
    expect(textBetween(words, 4000, 6000)).toEqual({ text: "Honestly? I'd have sold…", speaker: "B" });
    expect(textBetween(words, 99_000, 100_000)).toEqual({ text: "", speaker: "" });
  });
});

describe("captions", () => {
  it("groups up to four words, breaking after punctuation", () => {
    const b = words.filter((w) => w.speaker === "B");
    expect(buildCaptions(b).map((c) => c.text)).toEqual(["Honestly?", "I'd have sold him", "in January,", "and kept the rest."]);
  });

  it("keeps subtitles to one speaker and finds the one on screen", () => {
    const subs = subtitles(words);
    expect(subs.map((c) => c.text)).toEqual(["Welcome back.", "Who should we sell?", "Honestly?", "I'd have sold him in January,", "and kept the rest."]);
    expect(captionAt(subs, 4100)?.text).toBe("Honestly?");
    expect(captionAt(subs, 3500)?.text).toBe("Who should we sell?");
    expect(captionAt(subs, 99_000)).toBeNull();
  });
});

describe("exports", () => {
  it("writes SRT", () => {
    expect(toSrt([{ text: "Hi", start: 1500, end: 61_250 }])).toBe("1\n00:00:01,500 --> 00:01:01,250\nHi\n");
  });

  it("writes YouTube chapters from 0:00", () => {
    expect(chapterTime(3_725_000)).toBe("1:02:05");
    expect(
      youtubeChapters([
        { id: "a", title: "Intro", summary: "", startMs: 240, endMs: 60_000 },
        { id: "b", title: "Transfers", summary: "", startMs: 61_000, endMs: 90_000 },
      ]),
    ).toBe("0:00 Intro\n1:01 Transfers\n");
  });
});

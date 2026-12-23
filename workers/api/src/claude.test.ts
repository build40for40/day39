import type { Word } from "@day39/core";
import { afterEach, expect, it, vi } from "vitest";
import { findHighlights } from "./claude.ts";

const QUOTE = "Nobody ever became brave by waiting.";
const words: Word[] = QUOTE.split(" ").map((text, i) => ({ text, start: i * 400, end: i * 400 + 300, speaker: "A" }));

const answer = {
  chapters: [{ title: "Bravery", summary: "On being brave.", startLine: 1 }],
  quotes: [{ text: QUOTE, startLine: 1, endLine: 1, reason: "Strong opinion.", score: 9 }],
};
const review = { reviews: [{ id: 1, standsAlone: true, score: 8, reason: "Clear." }] };

const message = (content: unknown[], stop_reason: string | null) => ({
  id: "msg_test",
  type: "message",
  role: "assistant",
  model: "test",
  content,
  stop_reason,
  stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});

function streamed(text: string) {
  const events = [
    { type: "message_start", message: message([], null) },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: "message_stop" },
  ];
  return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "Content-Type": "text/event-stream" } });
}

afterEach(() => vi.unstubAllGlobals());

it("holds both calls to schemas without the numeric bounds the API rejects", async () => {
  const schemas: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    schemas.push(JSON.stringify(body.output_config.format.schema));
    return body.stream ? streamed(JSON.stringify(answer)) : Response.json(message([{ type: "text", text: JSON.stringify(review) }], "end_turn"));
  });

  const found = await findHighlights({ ANTHROPIC_API_KEY: "test", CLAUDE_MODEL: "pick", REVIEW_MODEL: "review" }, words);

  expect(found.chapters.map((c) => c.title)).toEqual(["Bravery"]);
  expect(found.highlights.map((h) => [h.text, h.score])).toEqual([[QUOTE, 8]]);
  expect(schemas).toHaveLength(2);
  for (const schema of schemas) expect(schema).not.toMatch(/"(minimum|maximum)":/);
});

import Anthropic from "@anthropic-ai/sdk";
import { buildLines, type Word } from "@day39/core";
import { z } from "zod";
import { Answer, applyAnswer, applyReview, buildPrompt, buildReviewPrompt, Review, REVIEW_SYSTEM, SYSTEM, type FoundChapter, type FoundHighlight } from "./highlights.ts";

/** The JSON Schema Claude's answer is held to. Every object is closed, as structured outputs require. */
function schemaOf(type: z.ZodType): Record<string, unknown> {
  const { $schema: _, ...schema } = z.toJSONSchema(type) as Record<string, unknown>;
  return schema;
}

function textOf(message: { content: { type: string }[]; stop_reason: string | null }): string {
  if (message.stop_reason === "refusal") throw new Error("Claude declined to read this transcript");
  if (message.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off before it finished");
  const text = message.content.find((b): b is { type: "text"; text: string } => b.type === "text");
  if (!text) throw new Error("Claude gave no answer");
  return text.text;
}

export interface ClaudeEnv {
  ANTHROPIC_API_KEY?: string;
  CLAUDE_MODEL: string;
  REVIEW_MODEL: string;
}

/**
 * Two calls: Claude reads the whole episode and picks chapters and candidate quotes, then a small
 * second call reviews each candidate from its text alone, as a stranger in a feed would.
 */
export async function findHighlights(env: ClaudeEnv, words: Word[]): Promise<{ chapters: FoundChapter[]; highlights: FoundHighlight[] }> {
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY isn't set");
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const lines = buildLines(words);

  // Streamed: two hours of transcript is about 50K tokens in, and thinking makes the answer slow to start.
  const stream = client.beta.messages.stream({
    model: env.CLAUDE_MODEL,
    max_tokens: 64000,
    system: SYSTEM,
    messages: [{ role: "user", content: buildPrompt(lines) }],
    output_config: { format: { type: "json_schema", schema: schemaOf(Answer) } },
    // If a safety classifier declines, the API reruns the request on a fallback model it picks.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  const answer = Answer.parse(JSON.parse(textOf(await stream.finalMessage())));
  const { chapters, candidates } = applyAnswer(answer, lines, words);

  const reviewed = await client.messages.create({
    model: env.REVIEW_MODEL,
    max_tokens: 16000,
    system: REVIEW_SYSTEM,
    messages: [{ role: "user", content: buildReviewPrompt(candidates) }],
    output_config: { format: { type: "json_schema", schema: schemaOf(Review) } },
  });
  const { kept, rejected } = applyReview(Review.parse(JSON.parse(textOf(reviewed))), candidates);
  for (const r of rejected) console.log("Review rejected quote", JSON.stringify(r));
  return { chapters, highlights: kept };
}

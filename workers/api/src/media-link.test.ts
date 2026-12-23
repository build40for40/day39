import { afterEach, expect, it, vi } from "vitest";
import { signMediaLink, verifyMediaLink } from "./media-link.ts";

const SECRET = "a-test-secret-that-is-long-enough";
const paramsOf = (link: string) => new URL(link, "https://example.com").searchParams;

afterEach(() => vi.useRealTimers());

it("opens the episode it was signed for and no other", () => {
  const params = paramsOf(signMediaLink(SECRET, "one"));
  expect(verifyMediaLink(SECRET, "one", params)).toBe(true);
  expect(verifyMediaLink(SECRET, "two", params)).toBe(false);
  expect(verifyMediaLink("another-secret", "one", params)).toBe(false);
  expect(verifyMediaLink(SECRET, "one", new URLSearchParams())).toBe(false);
});

it("stops working after an hour, and the expiry can't be moved", () => {
  vi.useFakeTimers();
  const params = paramsOf(signMediaLink(SECRET, "one"));
  vi.advanceTimersByTime(61 * 60_000);
  expect(verifyMediaLink(SECRET, "one", params)).toBe(false);
  params.set("expires", String(Date.now() + 60_000));
  expect(verifyMediaLink(SECRET, "one", params)).toBe(false);
});

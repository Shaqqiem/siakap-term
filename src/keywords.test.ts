import { test } from "node:test";
import assert from "node:assert/strict";
import { findKeywords } from "./keywords.ts";

const words = (s: string) => findKeywords(s).map((h) => `${s.slice(h.start, h.end)}:${h.tone}`);

test("status words get a tone, case-insensitive", () => {
  assert.deepEqual(words("| up | down | MATCH | Warning |"), ["up:good", "down:bad", "MATCH:good", "Warning:warn"]);
  assert.deepEqual(words("up / up (connected)"), ["up:good", "up:good", "connected:good"]);
  assert.deepEqual(words("3E-15 - Excellent"), ["Excellent:good"]);
});

test("only whole words", () => {
  assert.deepEqual(words("update backup uptime downtime setup up2 _up mismatched"), []);
  assert.deepEqual(words('{"up":{}}'), ["up:good"]);
});

test("positions are character offsets", () => {
  assert.deepEqual(findKeywords("ab down"), [{ start: 3, end: 7, tone: "bad" }]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBook, win } from "./medals.ts";

test("a medal is won once, and a bad save is cleaned", () => {
  const b = parseBook('{"swarm":{"boss":"2026-01-02","bad":5},"x":[1],"y":"no"}');
  assert.deepEqual(b, { swarm: { boss: "2026-01-02" } });
  assert.equal(win(b, "swarm", "boss", "2026-02-02"), false);
  assert.equal(win(b, "swarm", "wave10", "2026-02-02"), true);
  assert.equal(win(b, "swarm", "wave10", "2026-02-03"), false);
  assert.deepEqual(parseBook("not json"), {});
  assert.deepEqual(parseBook(null), {});
});

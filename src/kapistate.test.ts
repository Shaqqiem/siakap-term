import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanName, cleanRun, feed, festivals, fresh, growth, parseSave, stageOf } from "./kapistate.ts";

test("Kapi grows: fry, juvenile at 3 fish, big at 8", () => {
  assert.deepEqual([0, 2, 3, 7, 8, 50].map(stageOf), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual(growth(0), { left: 3, progress: 0 });
  assert.deepEqual(growth(5), { left: 3, progress: 0.4 });
  assert.deepEqual(growth(9), { left: 0, progress: 1 });
});

test("feeding unlocks coral and the golden rock once", () => {
  const s = fresh(100);
  assert.deepEqual(feed(s, false), { grew: false, unlocked: [] });
  assert.deepEqual(feed(s, false), { grew: false, unlocked: ["coral"] });
  assert.deepEqual(feed(s, true), { grew: true, unlocked: ["rock"] });
  assert.equal(s.fish, 4);
  assert.deepEqual(feed(s, true).unlocked, []);
  assert.deepEqual(cleanRun(s, 4), []);
  assert.deepEqual(cleanRun(s, 5), ["router"]);
  assert.deepEqual(cleanRun(s, 6), []);
});

test("a damaged or hand-edited save falls back safely", () => {
  assert.deepEqual(parseSave(null, 100), fresh(100));
  assert.deepEqual(parseSave("{oops", 100), fresh(100));
  assert.deepEqual(parseSave('"x"', 100), fresh(100));
  const s = parseSave(JSON.stringify({ name: "  Ikan\u0007‮  ", fish: -4, gold: "yes", coral: true, since: 999 }), 100);
  assert.deepEqual(s, { name: "Ikan", fish: 0, gold: false, coral: true, router: false, since: 100 });
  assert.equal(parseSave(JSON.stringify({ name: "", fish: 2.5 }), 100).name, "Kapi");
  assert.equal(cleanName("a".repeat(40)).length, 16);
});

test("the crowned siakap is exactly one in ten thousand", async () => {
  const { isRoyal, ROYAL_ODDS } = await import("./kapistate.ts");
  assert.equal(ROYAL_ODDS, 0.0001);
  assert.equal(isRoyal(0.0000999), true);
  assert.equal(isRoyal(0.0001), false);
  assert.equal(isRoyal(0.5), false);
});

test("festival weeks: from three days before, for as long as each lasts", () => {
  assert.deepEqual(festivals(new Date(2027, 2, 7)), ["raya"]); // 3 days before
  assert.deepEqual(festivals(new Date(2027, 2, 6)), []);
  assert.deepEqual(festivals(new Date(2027, 3, 9)), ["raya"]); // day 30
  assert.deepEqual(festivals(new Date(2027, 1, 6)), ["cny"]);
  assert.deepEqual(festivals(new Date(2026, 10, 15)), ["deepavali"]);
  assert.deepEqual(festivals(new Date(2026, 10, 16)), []);
  assert.deepEqual(festivals(new Date(2029, 1, 14)), ["raya", "cny"]);
});

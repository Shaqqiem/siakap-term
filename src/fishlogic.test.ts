import { test } from "node:test";
import assert from "node:assert/strict";
import { FISH_SPECS, fightStep, isFullMoon, moonPhase, pickKind, points, record, rollWeight, seeded, streakBonus, type Book, type Fight, type FishKind } from "./fishlogic.ts";

test("every kind appears, golden siakap is rare, boots are rarer than fish", () => {
  const rng = seeded(1);
  const n: Record<string, number> = {};
  for (let i = 0; i < 20000; i++) {
    const k = pickKind(rng);
    n[k] = (n[k] ?? 0) + 1;
  }
  for (const k of Object.keys(FISH_SPECS)) assert.ok(n[k] > 0, `${k} never appeared`);
  assert.ok(n.golden < n.siakap / 5, "golden siakap should be rare");
  assert.ok(n.boot < n.tilapia, "boots rarer than tilapia");
});

test("weights stay in range and points follow weight", () => {
  const rng = seeded(7);
  for (const k of Object.keys(FISH_SPECS) as FishKind[]) {
    for (let i = 0; i < 500; i++) {
      const kg = rollWeight(k, rng);
      const [a, b] = FISH_SPECS[k].kg;
      assert.ok(kg >= a - 0.05 && kg <= b + 0.05, `${k} ${kg}`);
    }
  }
  assert.equal(points("boot", 0.8), 0);
  assert.equal(points("siakap", 2), 60);
  assert.ok(points("golden", 6) > points("siakap", 8) * 3);
});

const fight = (strength: number): Fight => ({ distance: 300, maxLine: 600, tension: 0, strength, surge: 0 });

test("holding all the time snaps a strong fish; pumping lands it", () => {
  // Never letting go: the line snaps before a strong fish arrives.
  let f = fight(0.95);
  let r = "fighting";
  const rng = seeded(3);
  for (let t = 0; t < 30 && r === "fighting"; t += 0.05) r = fightStep(f, true, 0.05, rng);
  assert.equal(r, "snapped");
  // Reel while the line is loose, ease off when it's tight: landed.
  f = fight(0.95);
  r = "fighting";
  const rng2 = seeded(3);
  for (let t = 0; t < 60 && r === "fighting"; t += 0.05) r = fightStep(f, f.tension < 0.6, 0.05, rng2);
  assert.equal(r, "caught");
});

test("a weak fish comes in even if you just hold; doing nothing lets it go", () => {
  let f = fight(0.15);
  let r = "fighting";
  const rng = seeded(5);
  for (let t = 0; t < 30 && r === "fighting"; t += 0.05) r = fightStep(f, true, 0.05, rng);
  assert.equal(r, "caught");
  f = fight(0.7);
  r = "fighting";
  for (let t = 0; t < 120 && r === "fighting"; t += 0.05) r = fightStep(f, false, 0.05, rng);
  assert.equal(r, "escaped");
});

test("seeded random is repeatable and in [0, 1)", () => {
  const a = seeded(42), b = seeded(42);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test("the book counts catches, keeps the first day and spots records", () => {
  const b: Book = {};
  assert.deepEqual(record(b, "siakap", 3, "2026-12-13"), { isNew: true, isRecord: false });
  assert.deepEqual(record(b, "siakap", 2, "2026-12-14"), { isNew: false, isRecord: false });
  assert.deepEqual(record(b, "siakap", 5.5, "2026-12-15"), { isNew: false, isRecord: true });
  assert.deepEqual(b.siakap, { n: 3, bestKg: 5.5, first: "2026-12-13" });
});

test("a streak adds 10% per fish after the first, capped at double", () => {
  assert.equal(streakBonus(0), 1);
  assert.equal(streakBonus(1), 1);
  assert.equal(streakBonus(3), 1.2);
  assert.equal(streakBonus(50), 2);
});

test("moon phase: full and new moons land on known dates", () => {
  assert.ok(isFullMoon(new Date(Date.UTC(2026, 11, 24, 12))), "24 Dec 2026 is a full moon");
  assert.ok(moonPhase(new Date(Date.UTC(2026, 11, 9, 12))) < 0.04 || moonPhase(new Date(Date.UTC(2026, 11, 9, 12))) > 0.96, "9 Dec 2026 is a new moon");
  assert.ok(!isFullMoon(new Date(Date.UTC(2026, 11, 13, 12))));
});

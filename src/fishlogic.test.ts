import { test } from "node:test";
import assert from "node:assert/strict";
import { biteWait, comboBonus, FISH_SPECS, inZone, isFullMoon, LURES, moonPhase, pickBite, pickKind, points, record, reelStart, reelStep, RODS, rollWeight, seeded, streakBonus, topScores, type Book, type FishKind } from "./fishlogic.ts";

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

/** Plays the reel bar: hold while the zone's middle is below the fish. */
function play(kind: FishKind, rod = RODS[0], seed = 3, skill = true) {
  const r = reelStart(kind, rod);
  const rng = seeded(seed);
  let res = "fighting";
  for (let t = 0; t < 120 && res === "fighting"; t += 1 / 60) res = reelStep(r, skill ? r.zone + r.size / 2 + r.zv * 0.35 < r.fish : false, 1 / 60, rng);
  return res;
}

test("reeling: a player who follows the fish lands it; doing nothing loses it", () => {
  for (const k of ["tilapia", "siakap", "kembung", "keli"] as FishKind[]) {
    assert.equal(play(k), "caught", k);
    assert.equal(play(k, RODS[0], 3, false), "escaped", k);
  }
});

test("better rods land hard fish more often", () => {
  const wins = (rod: (typeof RODS)[number]) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((s) => play("giant", rod, s) === "caught").length;
  assert.ok(wins(RODS[3]) >= wins(RODS[0]), `legend ${wins(RODS[3])} vs bamboo ${wins(RODS[0])}`);
  assert.ok(wins(RODS[3]) >= 5, "the best rod lands a giant at least half the time");
});

test("the zone stays in the bar and the fish too", () => {
  const r = reelStart("golden", RODS[1]);
  const rng = seeded(9);
  for (let i = 0; i < 3000; i++) {
    reelStep(r, i % 200 < 120, 1 / 60, rng);
    assert.ok(r.zone >= 0 && r.zone + r.size <= 1.0001 && r.fish >= 0 && r.fish <= 1);
  }
  r.fish = r.zone;
  assert.ok(inZone(r));
});

test("lures change what bites and how soon", () => {
  const count = (lure: (typeof LURES)[number], kind: FishKind) => {
    const rng = seeded(4);
    let n = 0;
    for (let i = 0; i < 20000; i++) if (pickBite(rng, lure) === kind) n++;
    return n;
  };
  assert.ok(count(LURES[2], "kembung") > count(LURES[0], "kembung") * 2, "spinner draws kembung");
  assert.ok(count(LURES[3], "giant") > count(LURES[0], "giant") * 2, "glow lure draws giants");
  const rng = seeded(2);
  for (let i = 0; i < 1000; i++) {
    const w = biteWait(rng, LURES[0], false, false);
    assert.ok(w >= 1.5 && w <= 19.5, String(w));
  }
  const avg = (rain: boolean, rush: boolean) => {
    const r = seeded(8);
    let s = 0;
    for (let i = 0; i < 1000; i++) s += biteWait(r, LURES[0], rain, rush);
    return s / 1000;
  };
  assert.ok(avg(true, true) < avg(false, false) / 2);
});

test("tournament combo and score table", () => {
  assert.equal(comboBonus(1), 1);
  assert.equal(comboBonus(3), 1.5);
  assert.equal(comboBonus(99), 3);
  assert.deepEqual(topScores([50, 10, 300, 20, 5], 100), [300, 100, 50, 20, 10]);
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

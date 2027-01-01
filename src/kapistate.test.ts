import { test } from "node:test";
import assert from "node:assert/strict";
import { buy, buyFood, care, cleanName, cleanRun, coinsFor, dailyCoins, eat, feed, festivals, FOODS, fresh, growth, hat, neediest, parseSave, SHOP, stageOf, tick, wear } from "./kapistate.ts";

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
  const noClock = (k: ReturnType<typeof fresh>) => ({ ...k, at: 0 });
  assert.deepEqual(noClock(parseSave(null, 100)), noClock(fresh(100)));
  assert.deepEqual(noClock(parseSave("{oops", 100)), noClock(fresh(100)));
  assert.deepEqual(noClock(parseSave('"x"', 100)), noClock(fresh(100)));
  const s = parseSave(JSON.stringify({ name: "  Ikan\u0007‮  ", fish: -4, gold: "yes", coral: true, since: 999 }), 100);
  assert.deepEqual(noClock(s), noClock({ ...fresh(100), name: "Ikan", coral: true }));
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

test("needs drop over time, slower and never below 15 while away", () => {
  const s = fresh(100);
  s.at = 0;
  tick(s, 4 * 3_600_000);
  assert.equal(s.hunger, 60);
  assert.equal(s.clean, 80);
  const a = fresh(100);
  a.at = 0;
  tick(a, 100 * 3_600_000, true);
  assert.equal(a.hunger, 15);
  assert.equal(neediest(a), "hunger");
  const z = fresh(100);
  z.at = 0;
  z.asleep = true;
  z.energy = 40;
  tick(z, 10 * 3_600_000);
  assert.equal(z.energy, 100);
  assert.equal(z.asleep, false, "wakes up when rested");
});

test("eating takes the best fish first; the shop needs coins and sells once", () => {
  const s = fresh(1);
  s.hunger = 10;
  s.pantry = { tilapia: 2, golden: 1 };
  assert.equal(eat(s), "golden");
  assert.equal(s.hunger, 55);
  assert.equal(eat(s), "tilapia");
  assert.equal(eat(s), "tilapia");
  assert.equal(eat(s), null);
  assert.deepEqual(s.pantry, {});
  s.coins = 30;
  assert.equal(buy(s, "castle"), false);
  assert.equal(buy(s, "duck"), true);
  assert.equal(buy(s, "duck"), false);
  assert.equal(s.coins, 10);
  care(s, "clean");
  assert.equal(s.clean, 100);
  assert.equal(dailyCoins(s, 5), 10);
  assert.equal(dailyCoins(s, 5), 0);
  assert.equal(coinsFor(0), 0);
  assert.equal(coinsFor(3), 1);
  assert.equal(coinsFor(250), 25);
});

test("a saved pet with junk in its care fields loads safely", () => {
  const s = parseSave(JSON.stringify({ name: "X", hunger: 500, pantry: { "<b>": 3, siakap: 2, keli: -1 }, owned: ["duck", "hack"], coins: "9" }), 10);
  assert.equal(s.hunger, 80);
  assert.deepEqual(s.pantry, { siakap: 2 });
  assert.deepEqual(s.owned, ["duck"]);
  assert.equal(s.coins, 20);
});

test("food costs coins, goes into the pantry, and the fullest meal is eaten first", () => {
  const s = fresh(1);
  s.coins = 10;
  s.hunger = 10;
  assert.equal(buyFood(s, "satay"), false, "12 coins: too dear");
  assert.equal(buyFood(s, "pellets"), true);
  assert.equal(buyFood(s, "prawn"), true);
  assert.equal(s.coins, 1);
  assert.deepEqual(s.pantry, { pellets: 1, prawn: 1 });
  assert.equal(buyFood(s, "nope" as never), false);
  assert.equal(eat(s), "prawn");
  assert.equal(s.hunger, 35);
  assert.equal(eat(s), "pellets");
  assert.equal(s.hunger, 50);
  // A treat lifts fun too.
  s.coins = 100;
  s.fun = 50;
  buyFood(s, "cake");
  assert.equal(eat(s), "cake");
  assert.equal(s.fun, 65);
  // Every food has a price and fills something.
  for (const f of FOODS) assert.ok(f.price > 0 && f.hunger > 0, f.id);
});

test("hats: the last one bought or picked is worn; decorations stay", () => {
  const s = fresh(1);
  s.coins = 1000;
  assert.equal(hat(s), null);
  assert.equal(buy(s, "songkok"), true);
  assert.equal(buy(s, "party"), true);
  assert.equal(buy(s, "lights"), true);
  assert.equal(hat(s), "party");
  assert.equal(wear(s, "songkok"), true);
  assert.equal(hat(s), "songkok");
  assert.equal(wear(s, "chef"), false, "not owned");
  assert.equal(wear(s, "lights"), false, "not a hat");
  assert.ok(s.owned.includes("lights"));
  // The order survives a reload, so the same hat stays on.
  assert.equal(hat(parseSave(JSON.stringify(s), 1)), "songkok");
  assert.ok(SHOP.filter((i) => i.kind === "hat").length >= 3);
  assert.ok(SHOP.filter((i) => i.kind === "decor").length >= 8);
});

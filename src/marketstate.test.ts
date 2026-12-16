import { test } from "node:test";
import assert from "node:assert/strict";
import { compareVersions, marketState } from "./marketstate.ts";

test("versions compare by number", () => {
  assert.equal(compareVersions("2.10", "2.9"), 1);
  assert.equal(compareVersions("v1.0", "1.0.0"), 0);
  assert.equal(compareVersions("1.4", "1.4.1"), -1);
  assert.equal(compareVersions("1.0-beta", "1.0-alpha"), 1);
});

test("listed plugin vs installed ones", () => {
  const installed = [
    { name: "Clock", version: "2.0", author: "me" },
    { name: "Proxy", version: "3.0", author: "net team" },
  ];
  assert.deepEqual(marketState({ name: "Clock", version: "2.1", author: "me" }, installed), { state: "update", have: "2.0" });
  assert.deepEqual(marketState({ name: "Clock", version: "2.0", author: "me" }, installed), { state: "installed", have: "2.0" });
  assert.deepEqual(marketState({ name: "Proxy", version: "2.0", author: "net team" }, installed), { state: "newer", have: "3.0" });
  assert.deepEqual(marketState({ name: "Proxy", version: "9", author: "someone" }, installed), { state: "clash", have: "net team" });
  assert.deepEqual(marketState({ name: "New", version: "1", author: "x" }, installed), { state: "install" });
});

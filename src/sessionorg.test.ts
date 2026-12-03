import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionMatches, sessionColor } from "./sessionorg.ts";
import type { Session } from "./api";
const session = { name: "Core switch", host: "example.test", user: "operator", folder: "Network", tags: ["Cisco"], environment: "Production" } as Session;
test("session search combines organization and existing fields", () => {
  assert.ok(sessionMatches(session, "production cisco core"));
  assert.ok(!sessionMatches(session, "lab"));
  assert.ok(sessionMatches({ ...session, tags: undefined, environment: undefined }, "core"));
});
test("session color is restricted to known classes", () => {
  assert.equal(sessionColor("red"), "session-color-red");
  assert.equal(sessionColor("red other"), "");
  assert.equal(sessionColor(), "");
});

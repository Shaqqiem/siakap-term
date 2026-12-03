import { test } from "node:test";
import assert from "node:assert/strict";
import { cycleIndex, sameConnection } from "./workflow.ts";
test("pane cycling wraps and handles empty or missing selection", () => {
  assert.equal(cycleIndex(0, -1, 1), null);
  assert.equal(cycleIndex(4, 3, 1), 0);
  assert.equal(cycleIndex(4, 0, -1), 3);
  assert.equal(cycleIndex(4, -1, -1), 3);
  assert.equal(cycleIndex(4, -1, 1), 0);
  assert.equal(cycleIndex(1, 0, 1), 0);
});

test("macro connection guard rejects replacement, closure and cancellation", () => {
  const pane = { disposed: false, status: "connected", termId: 42 };
  assert.ok(sameConnection(pane, 42, false));
  assert.ok(!sameConnection(pane, 43, false));
  assert.ok(!sameConnection(pane, 42, true));
  assert.ok(!sameConnection({ ...pane, disposed: true }, 42, false));
  assert.ok(!sameConnection({ ...pane, status: "closed" }, 42, false));
  assert.ok(!sameConnection({ ...pane, termId: null }, 42, false));
});

import { ConnectionScope, PromptWaits } from "./workflow.ts";
import { ConnectionAttempt } from "./connection.ts";

function scopedPane() {
  const attempt = new ConnectionAttempt(); attempt.begin();
  return { attempt, termId: 42 as number | null, status: "connected", disposed: false, tail: "" };
}

test("deferred actions stay bound to the original connection and unlocked lifetime", () => {
  const pane = scopedPane(), scope = new ConnectionScope();
  const old = scope.capture(pane)!;
  assert.ok(old());
  pane.attempt.begin();
  assert.equal(old(), false, "a reconnect invalidates even if the terminal ID is unchanged");
  const current = scope.capture(pane)!;
  assert.ok(current());
  scope.invalidate();
  assert.equal(current(), false, "lock/reunlock invalidates even a retained connection");
  assert.ok(scope.capture(pane)!());
  pane.disposed = true;
  assert.equal(scope.capture(pane), null);
});

test("paste may finish on the same connecting attempt but never a replacement", () => {
  const pane = scopedPane(), scope = new ConnectionScope();
  pane.status = "connecting"; pane.termId = null;
  assert.equal(scope.capture(pane), null);
  const valid = scope.capture(pane, true)!;
  assert.ok(valid());
  pane.status = "connected"; pane.termId = 43;
  assert.ok(valid());
  pane.attempt.begin(); pane.termId = 44;
  assert.equal(valid(), false);
});

test("prompt waiter is superseded safely; old timeout cannot erase the new waiter", async () => {
  const pane = scopedPane(), scope = new ConnectionScope(), waits = new PromptWaits<typeof pane>();
  const first = waits.wait(pane, scope.capture(pane)!, 20);
  pane.attempt.begin(); pane.termId = 43;
  const next = waits.wait(pane, scope.capture(pane)!, 1000);
  assert.equal(await first, false);
  await new Promise(resolve => setTimeout(resolve, 40));
  pane.tail = "device> "; waits.notify(pane);
  assert.equal(await next, true);
});

test("prompt wait rejects replacement output and cancels all on lock", async () => {
  const pane = scopedPane(), scope = new ConnectionScope(), waits = new PromptWaits<typeof pane>();
  const original = scope.capture(pane)!;
  const first = waits.wait(pane, original, 1000);
  pane.attempt.begin(); pane.tail = "$ "; waits.notify(pane);
  assert.equal(await first, false);
  const current = scope.capture(pane)!;
  assert.equal(await waits.wait(pane, current, 1000), true);
  scope.invalidate(); waits.cancelAll();
  assert.equal(current(), false, "even an already resolved prompt cannot authorize a later continuation");
  pane.tail = "";
  const other = waits.wait(pane, scope.capture(pane)!, 1000);
  scope.invalidate(); waits.cancelAll();
  assert.equal(await other, false);
});

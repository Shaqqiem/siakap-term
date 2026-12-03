import { test } from "node:test";
import assert from "node:assert/strict";
import { ConnectionAttempt } from "./connection.ts";
test("old channels cannot end a replacement connection", () => {
  const state = new ConnectionAttempt();
  const first = state.begin();
  const next = state.begin();
  assert.equal(state.end(first), false);
  assert.equal(state.current(next), true);
  assert.equal(state.latest(first), false);
});
test("exit before open response and duplicate exit are rejected", () => {
  const state = new ConnectionAttempt();
  const id = state.begin();
  assert.equal(state.end(id), true);
  assert.equal(state.current(id), false);
  assert.equal(state.end(id), false);
  assert.equal(state.latest(id), true);
});
test("invalidation rejects late responses and scheduled retries", () => {
  const state = new ConnectionAttempt();
  const id = state.begin();
  state.invalidate();
  assert.equal(state.current(id), false);
  assert.equal(state.latest(id), false);
  assert.equal(state.current(state.begin()), true);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { nextIndex, rowActivation } from "./panelkeys.ts";

test("keyboard menu wraps and handles empty or unfocused lists", () => {
  assert.equal(nextIndex(0, -1, "ArrowDown"), null);
  assert.equal(nextIndex(3, -1, "ArrowDown"), 0);
  assert.equal(nextIndex(3, -1, "ArrowUp"), 2);
  assert.equal(nextIndex(3, 2, "ArrowDown"), 0);
  assert.equal(nextIndex(3, 0, "ArrowUp"), 2);
  assert.equal(nextIndex(3, 1, "Home"), 0);
  assert.equal(nextIndex(3, 1, "End"), 2);
  assert.equal(nextIndex(3, 1, "Enter"), null);
});
test("nested buttons and held keys cannot activate a parent row", () => {
  assert.equal(rowActivation("Enter", true, false), true);
  assert.equal(rowActivation(" ", true, false), true);
  assert.equal(rowActivation("Enter", false, false), false);
  assert.equal(rowActivation("Enter", true, true), false);
  assert.equal(rowActivation("Escape", true, false), false);
});

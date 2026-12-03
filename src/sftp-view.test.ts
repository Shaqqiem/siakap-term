import { test } from "node:test";
import assert from "node:assert/strict";
import { ListingGate, sameFileView } from "./sftp-view.ts";

test("only the newest listing can update the SFTP view", () => {
  const gate = new ListingGate();
  const a = gate.begin(), b = gate.begin();
  assert.equal(gate.current(a), false);
  assert.equal(gate.current(b), true);
  gate.invalidate();
  assert.equal(gate.current(b), false);
});
test("file actions reject replaced, locked or refocused connections", () => {
  const a = { pane: 1, term: 2, generation: 3, view: 4 };
  assert.equal(sameFileView(a, { ...a }), true);
  for (const k of ["pane", "term", "generation", "view"] as const) assert.equal(sameFileView(a, { ...a, [k]: a[k] + 1 }), false);
  assert.equal(sameFileView(a, null), false);
  assert.equal(sameFileView(null, null), false);
});

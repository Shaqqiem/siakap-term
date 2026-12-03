import { test } from "node:test";
import assert from "node:assert/strict";
import { validWorkspace, type WorkspaceNode } from "./workspace.ts";
const leaf: WorkspaceNode = { type: "leaf", session: "saved-id" };
const split = (a: WorkspaceNode, b: WorkspaceNode): WorkspaceNode => ({ type: "split", dir: "h", ratio: .5, a, b });
test("workspace accepts four cells and rejects five", () => {
  assert.equal(validWorkspace(split(split(leaf, leaf), split(leaf, leaf))), 4);
  assert.equal(validWorkspace(split(split(leaf, leaf), split(leaf, split(leaf, leaf)))), 0);
});
test("workspace rejects invalid ratios and references", () => {
  assert.equal(validWorkspace({ type: "split", dir: "v", ratio: NaN, a: leaf, b: leaf }), 0);
  assert.equal(validWorkspace({ type: "leaf", session: "" }), 0);
  assert.equal(validWorkspace({ type: "leaf", session: null }), 1);
});

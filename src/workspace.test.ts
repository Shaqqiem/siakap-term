import { test } from "node:test";
import assert from "node:assert/strict";
import { validWorkspace, workspaceColour, workspaceSessions, workspaceTabs, type WorkspaceNode } from "./workspace.ts";

test("older workspaces (one layout) open as one tab; newer ones open every tab", () => {
  const leaf = (session: string | null): WorkspaceNode => ({ type: "leaf", session });
  assert.deepEqual(workspaceTabs({ id: "1", name: "old", root: leaf("a") }), [leaf("a")]);
  assert.deepEqual(workspaceTabs({ id: "2", name: "new", root: leaf("a"), tabs: [leaf("a"), leaf("b")] }), [leaf("a"), leaf("b")]);
});

test("workspace counts the panes that open a session, and keeps a colour per name", () => {
  const leaf = (session: string | null): WorkspaceNode => ({ type: "leaf", session });
  const root: WorkspaceNode = { type: "split", dir: "h", ratio: 0.5, a: leaf("a"), b: { type: "split", dir: "v", ratio: 0.5, a: leaf(null), b: leaf("b") } };
  assert.equal(workspaceSessions(root), 2);
  assert.equal(workspaceSessions(leaf(null)), 0);
  assert.equal(workspaceSessions({ type: "leaf", session: null, shell: "wsl:Ubuntu" }), 1);
  assert.equal(validWorkspace({ type: "leaf", session: null, shell: "wsl:Ubuntu-22.04" }), 1);
  assert.equal(validWorkspace({ type: "leaf", session: null, shell: "wsl:x;calc" }), 0);
  assert.equal(workspaceColour("Production"), workspaceColour("Production"));
  assert.match(workspaceColour(""), /^#[0-9a-f]{6}$/);
});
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

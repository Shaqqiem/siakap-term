export type WorkspaceNode = { type: "leaf"; session: string | null; shell?: string } | { type: "split"; dir: "h" | "v"; ratio: number; a: WorkspaceNode; b: WorkspaceNode };
export interface Workspace { id: string; name: string; root: WorkspaceNode; tabs?: WorkspaceNode[] }
/** A workspace's tabs (older saves hold only `root`). */
export const workspaceTabs = (w: Workspace): WorkspaceNode[] => (w.tabs?.length ? w.tabs : [w.root]);
/** How many panes in a saved layout open something: a saved session or a shell (the rest are empty). */
export function workspaceSessions(n: WorkspaceNode): number {
  return n.type === "leaf" ? (n.session || n.shell ? 1 : 0) : workspaceSessions(n.a) + workspaceSessions(n.b);
}

const WS_COLOURS = ["#10b981", "#38bdf8", "#f59e0b", "#a78bfa", "#f472b6", "#f87171"];
/** A steady colour per workspace name, for its dot. */
export function workspaceColour(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return WS_COLOURS[h % WS_COLOURS.length];
}

export function validWorkspace(n: WorkspaceNode, depth = 0): number {
  if (!n || depth > 3) return 0;
  if (n.type === "leaf") {
    if (n.shell !== undefined && !(typeof n.shell === "string" && /^[A-Za-z0-9._: -]{1,64}$/.test(n.shell))) return 0;
    return n.session === null || (typeof n.session === "string" && n.session.length > 0 && n.session.length <= 128 && !/[\x00-\x1f\x7f]/.test(n.session)) ? 1 : 0;
  }
  if (n.type !== "split" || !["h", "v"].includes(n.dir) || !Number.isFinite(n.ratio) || n.ratio < .1 || n.ratio > .9) return 0;
  const a = validWorkspace(n.a, depth + 1), b = validWorkspace(n.b, depth + 1);
  return a && b && a + b <= 4 ? a + b : 0;
}

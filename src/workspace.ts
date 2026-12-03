export type WorkspaceNode = { type: "leaf"; session: string | null } | { type: "split"; dir: "h" | "v"; ratio: number; a: WorkspaceNode; b: WorkspaceNode };
export interface Workspace { id: string; name: string; root: WorkspaceNode }
export function validWorkspace(n: WorkspaceNode, depth = 0): number {
  if (!n || depth > 3) return 0;
  if (n.type === "leaf") return n.session === null || (typeof n.session === "string" && n.session.length > 0 && n.session.length <= 128 && !/[\x00-\x1f\x7f]/.test(n.session)) ? 1 : 0;
  if (n.type !== "split" || !["h", "v"].includes(n.dir) || !Number.isFinite(n.ratio) || n.ratio < .1 || n.ratio > .9) return 0;
  const a = validWorkspace(n.a, depth + 1), b = validWorkspace(n.b, depth + 1);
  return a && b && a + b <= 4 ? a + b : 0;
}

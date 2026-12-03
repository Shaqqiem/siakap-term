// Identity of the selected SSH connection and the current unlocked view.
// A pane can reconnect, and lock/unlock can preserve an existing connection.
export interface FileView {
  pane: number;
  term: number;
  generation: number;
  view: number;
}
export function sameFileView(a: FileView | null, b: FileView | null): boolean {
  return !!a && !!b && a.pane === b.pane && a.term === b.term && a.generation === b.generation && a.view === b.view;
}
export class ListingGate {
  private seq = 0;
  begin(): number { return ++this.seq; }
  invalidate(): void { ++this.seq; }
  current(seq: number): boolean { return seq === this.seq; }
}

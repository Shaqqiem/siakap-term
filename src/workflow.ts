/** Cycle through the occupied panes in split-tree order. */
export function cycleIndex(count: number, current: number, direction: 1 | -1): number | null {
  if (count <= 0) return null;
  if (current < 0 || current >= count) return direction === 1 ? 0 : count - 1;
  return (current + direction + count) % count;
}

/** A macro must never follow a pane into a replacement connection. */
export function sameConnection(pane: { disposed: boolean; status: string; termId: number | null }, original: number, aborted: boolean): boolean {
  return !aborted && !pane.disposed && pane.status === "connected" && pane.termId === original;
}

interface ScopedPane {
  disposed: boolean;
  status: string;
  termId: number | null;
  attempt: { capture(): number | null; current(generation: number): boolean };
}

/** Capture the specific connection and unlocked lifetime before an async UI action. */
export class ConnectionScope {
  private epoch = 0;

  invalidate() { this.epoch++; }

  capture(pane: ScopedPane, allowConnecting = false): (() => boolean) | null {
    const epoch = this.epoch;
    const generation = pane.attempt.capture();
    const id = pane.termId;
    if (generation === null || pane.disposed ||
        !(pane.status === "connected" && id !== null || allowConnecting && pane.status === "connecting" && id === null)) return null;
    return () => this.epoch === epoch && !pane.disposed && pane.attempt.current(generation) &&
      (id !== null ? pane.status === "connected" && pane.termId === id :
        pane.status === "connecting" && pane.termId === null || pane.status === "connected" && pane.termId !== null);
  }
}

/** One prompt waiter per pane. An old timeout cannot remove a replacement waiter. */
export class PromptWaits<P extends { tail: string }> {
  private pending = new Map<P, { check: () => void; cancel: () => void }>();

  notify(pane: P) { this.pending.get(pane)?.check(); }
  cancel(pane: P) { this.pending.get(pane)?.cancel(); }
  cancelAll() { for (const p of this.pending.keys()) this.cancel(p); }

  wait(pane: P, valid: () => boolean, timeoutMs: number): Promise<boolean> {
    this.cancel(pane);
    const ready = () => /[$#>%❯]\s*$/.test(pane.tail);
    if (!valid()) return Promise.resolve(false);
    if (ready()) return Promise.resolve(true);
    return new Promise(resolve => {
      let finished = false;
      const done = (value: boolean) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        clearInterval(poll);
        if (this.pending.get(pane) === waiter) this.pending.delete(pane);
        resolve(value);
      };
      const waiter = { check: () => { if (!valid()) done(false); else if (ready()) done(true); }, cancel: () => done(false) };
      const timer = setTimeout(waiter.cancel, timeoutMs);
      const poll = setInterval(() => { if (!valid()) waiter.cancel(); }, 250);
      this.pending.set(pane, waiter);
    });
  }
}

// Explicit, single-line input to a fixed set of connections. Never mirror xterm
// onData: it also carries paste, mouse reports and terminal-generated replies.
export interface BroadcastPane {
  uid: number;
  termId: number | null;
  disposed: boolean;
  status: string;
  attempt: { capture(): number | null; current(generation: number): boolean };
}

export interface BroadcastTarget<P extends BroadcastPane> {
  pane: P;
  id: number;
  generation: number;
}

export const MAX_BROADCAST_LINE = 512;

/** Only one deliberately submitted printable ASCII line, plus one Enter. */
export function broadcastLine(line: string): string | null {
  if (!line.trim() || line.length > MAX_BROADCAST_LINE || /[^\x20-\x7e]/.test(line)) return null;
  return line + "\r";
}

export function captureTarget<P extends BroadcastPane>(pane: P): BroadcastTarget<P> | null {
  const generation = pane.attempt.capture();
  return !pane.disposed && pane.status === "connected" && pane.termId !== null && generation !== null
    ? { pane, id: pane.termId, generation } : null;
}

export function targetCurrent<P extends BroadcastPane>(target: BroadcastTarget<P>): boolean {
  const p = target.pane;
  return !p.disposed && p.status === "connected" && p.termId === target.id && p.attempt.current(target.generation);
}

export interface BroadcastResult {
  /** Number of writes acknowledged by the IPC, not proof of remote execution. */
  queued: number;
  total: number;
  state: "queued" | "cancelled" | "failed" | "invalid" | "busy";
}

/** No timers, storage, terminal data listeners, automatic retries or parallel writes. */
export class Broadcast<P extends BroadcastPane> {
  private armed: readonly BroadcastTarget<P>[] | null = null;
  private sending = false;

  get active() { return this.armed !== null; }
  get busy() { return this.sending; }
  get targets(): readonly BroadcastTarget<P>[] { return this.armed ?? []; }

  arm(targets: readonly BroadcastTarget<P>[], allowed: (target: BroadcastTarget<P>) => boolean): boolean {
    if (this.armed || this.sending || targets.length < 2 || targets.length > 4 ||
        new Set(targets.map(t => t.id)).size !== targets.length ||
        new Set(targets.map(t => t.pane.uid)).size !== targets.length ||
        !targets.every(t => targetCurrent(t) && allowed(t))) return false;
    this.armed = targets.map(t => ({ ...t }));
    return true;
  }

  disarm() { this.armed = null; }

  validate(allowed: (target: BroadcastTarget<P>) => boolean): boolean {
    const targets = this.armed;
    if (!targets) return false;
    if (targets.every(t => targetCurrent(t) && allowed(t))) return true;
    this.disarm();
    return false;
  }

  async send(line: string, allowed: (target: BroadcastTarget<P>) => boolean,
    write: (target: BroadcastTarget<P>, data: string) => Promise<void>): Promise<BroadcastResult> {
    const targets = this.armed;
    const total = targets?.length ?? 0;
    const data = broadcastLine(line);
    if (this.sending) return { queued: 0, total, state: "busy" };
    if (!targets || data === null) return { queued: 0, total, state: "invalid" };
    let queued = 0;
    this.sending = true;
    try {
      for (const t of targets) {
        // Recheck every target before each individual write, not only once.
        if (this.armed !== targets || !this.validate(allowed)) return { queued, total, state: "cancelled" };
        try {
          await write(t, data);
          queued++;
        } catch {
          this.disarm();
          return { queued, total, state: "failed" };
        }
      }
      if (this.armed !== targets || !this.validate(allowed)) return { queued, total, state: "cancelled" };
      return { queued, total, state: "queued" };
    } finally {
      this.sending = false;
    }
  }
}

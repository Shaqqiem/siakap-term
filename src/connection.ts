/** A channel belongs to exactly one open attempt, including authentication retries. */
export class ConnectionAttempt {
  private generation = 0;
  private ended = false;
  begin(): number { this.ended = false; return ++this.generation; }
  /** Snapshot a live attempt without exposing a mutable generation. */
  capture(): number | null { return this.generation > 0 && !this.ended ? this.generation : null; }
  current(id: number): boolean { return id === this.generation && !this.ended; }
  end(id: number): boolean {
    if (!this.current(id)) return false;
    this.ended = true;
    return true;
  }
  latest(id: number): boolean { return id === this.generation; }
  invalidate(): void { ++this.generation; this.ended = true; }
}

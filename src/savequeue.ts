// Serialize writes; a failed write must not poison the queue.
export class SaveQueue {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(write: () => Promise<T>): Promise<T> {
    const result = this.tail.then(write);
    this.tail = result.catch(() => {});
    return result;
  }
}

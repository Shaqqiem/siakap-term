import { test } from "node:test";
import assert from "node:assert/strict";
import { Broadcast, broadcastLine, captureTarget } from "./broadcast.ts";
import { ConnectionAttempt } from "./connection.ts";

function pane(uid: number) {
  const attempt = new ConnectionAttempt(); attempt.begin();
  return { uid, termId: uid + 100, status: "connected", disposed: false, attempt };
}
function armed() {
  const panes = [pane(1), pane(2), pane(3)];
  const targets = panes.map(p => captureTarget(p)!);
  const run = new Broadcast<typeof panes[number]>();
  assert.equal(run.arm(targets, () => true), true);
  return { panes, targets, run };
}

test("broadcast sends exactly one printable line and rejects control and multi-line input", () => {
  assert.equal(broadcastLine("show interfaces"), "show interfaces\r");
  for (const s of ["", "  ", "x\ny", "x\ry", "\x1b[200~x", "x\t", "x\x7f", "x\u0085", "a".repeat(513)]) assert.equal(broadcastLine(s), null);
  assert.equal(broadcastLine("a".repeat(512))?.length, 513);
});

test("arm requires distinct, connected, current and allowed targets", () => {
  const a = pane(1), b = pane(2);
  const x = captureTarget(a)!, y = captureTarget(b)!;
  const run = new Broadcast<typeof a>();
  assert.equal(run.arm([x], () => true), false);
  assert.equal(run.arm([x, x], () => true), false);
  assert.equal(run.arm([x, y], t => t.id === x.id), false);
  b.attempt.begin();
  assert.equal(run.arm([x, y], () => true), false);
  assert.equal(run.arm([x, captureTarget(b)!], () => true), true);
  assert.equal(run.arm([x, captureTarget(b)!], () => true), false);
});

test("send only to explicitly armed connections, in order", async () => {
  const { run } = armed(); const writes: unknown[] = [];
  const result = await run.send("show version", () => true, async (t, data) => { writes.push([t.id, data]); });
  assert.deepEqual(result, { queued: 3, total: 3, state: "queued" });
  assert.deepEqual(writes, [[101, "show version\r"], [102, "show version\r"], [103, "show version\r"]]);
});

test("first write error disarms and no later writes start", async () => {
  const { run } = armed(); const writes: number[] = [];
  const result = await run.send("show version", () => true, async t => { writes.push(t.id); if (t.id === 102) throw Error("test"); });
  assert.deepEqual(writes, [101, 102]);
  assert.deepEqual(result, { queued: 1, total: 3, state: "failed" });
  assert.equal(run.active, false);
});

test("disconnect or generation change of any target stops subsequent writes", async () => {
  const { run, panes } = armed(); const writes: number[] = [];
  const result = await run.send("show version", () => true, async t => { writes.push(t.id); panes[2].attempt.begin(); });
  assert.deepEqual(writes, [101]);
  assert.deepEqual(result, { queued: 1, total: 3, state: "cancelled" });
  assert.equal(run.active, false);
});

test("disarming in flight prevents rearming and additional writes", async () => {
  const { run, targets } = armed(); const writes: number[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const task = run.send("show version", () => true, async t => { writes.push(t.id); await pending; });
  assert.equal(run.busy, true);
  assert.equal((await run.send("other", () => true, async () => {})).state, "busy");
  run.disarm();
  assert.equal(run.arm(targets, () => true), false);
  release();
  assert.deepEqual(await task, { queued: 1, total: 3, state: "cancelled" });
  assert.deepEqual(writes, [101]);
  assert.equal(run.busy, false);
});

test("locked or changed tab before dispatch rejects the whole send", async () => {
  const { run } = armed(); const writes: number[] = [];
  const result = await run.send("show version", () => false, async t => { writes.push(t.id); });
  assert.deepEqual(writes, []);
  assert.deepEqual(result, { queued: 0, total: 3, state: "cancelled" });
  assert.equal(run.active, false);
});

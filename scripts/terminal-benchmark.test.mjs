import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./terminal-benchmark.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });

for (const kind of ['ascii', 'unicode', 'long']) {
  test(`${kind}: exact rows, sequence, byte count and repeatability`, () => {
    const result = run(kind, '10');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    const rows = result.stdout.trimEnd().split('\n');
    const data = rows.slice(1, -1);
    assert.equal(data.length, 10);
    assert.deepEqual(data.map(r => r.slice(0, 7)), Array.from({ length: 10 }, (_, i) => String(i + 1).padStart(7, '0')));
    const bytes = Buffer.byteLength(data.join('\n') + '\n', 'utf8');
    assert.equal(rows[0], `SIAKAP BENCH START ${kind} lines=10 payloadBytes=${bytes}`);
    assert.equal(rows.at(-1), `SIAKAP BENCH END ${kind} lines=10 payloadBytes=${bytes}`);
    if (kind === 'unicode') assert.match(data[0], /\u{1f680}/u);
    if (kind === 'long') assert.equal(data[0].length, 4104);
    assert.equal(run(kind, '10').stdout, result.stdout);
  });
}
test('rejects invalid arguments and excessive output without printing a start marker', () => {
  for (const args of [['bad', '1'], ['ascii', '0'], ['ascii', '1.5'], ['ascii', '1000001'], ['long', '20000'], ['ascii', '1', 'extra']]) {
    const result = run(...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.notEqual(result.stderr, '');
  }
});
test('large output traverses the chunked write path without dropping lines', () => {
  const result = run('ascii', '10000');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.split('\n').length, 10003);
  assert.match(result.stdout, /\n0010000 /);
});

// Local developer fixture: deterministic synthetic terminal output, no IPC or network.
// Run inside a disposable local terminal, never against a remote device.
import { once } from 'node:events';

const payloads = Object.freeze({
  ascii: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 abcdefghijklmnopqrstuvwxyz',
  unicode: 'Unicode: caf\u00e9 \u4e2d\u6587 \u65e5\u672c\u8a9e \u0645\u0631\u062d\u0628\u0627 \u{1f680} e\u0301',
  long: '0123456789abcdef'.repeat(256),
});
const maxBytes = 64 * 1024 * 1024;
const [kind = 'ascii', count = '50000', ...extra] = process.argv.slice(2);
const lines = Number(count);
if (extra.length || !Object.hasOwn(payloads, kind) || !/^[1-9][0-9]*$/.test(count) ||
    !Number.isSafeInteger(lines) || lines > 1000000) {
  console.error('Usage: node scripts/terminal-benchmark.mjs [ascii|unicode|long] [1..1000000 lines]');
  process.exitCode = 2;
} else {
  const data = payloads[kind];
  const rowBytes = Buffer.byteLength(`0000001 ${data}\n`, 'utf8');
  const bytes = lines * rowBytes;
  if (bytes > maxBytes) {
    console.error('Synthetic output exceeds the 64 MiB limit. Reduce the line count.');
    process.exitCode = 2;
  } else {
    const write = async (chunk) => {
      if (!process.stdout.write(chunk)) await once(process.stdout, 'drain');
    };
    await write(`SIAKAP BENCH START ${kind} lines=${lines} payloadBytes=${bytes}\n`);
    let chunk = '';
    for (let n = 1; n <= lines; n++) {
      chunk += `${String(n).padStart(7, '0')} ${data}\n`;
      if (chunk.length >= 32768) {
        await write(chunk);
        chunk = '';
      }
    }
    if (chunk) await write(chunk);
    await write(`SIAKAP BENCH END ${kind} lines=${lines} payloadBytes=${bytes}\n`);
  }
}

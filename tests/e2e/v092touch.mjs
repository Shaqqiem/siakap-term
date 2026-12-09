// Key attached to WSL blinks (FIDO2 UPNEEDED in usbmon) -> Touch your security key.
import fs from "node:fs";
import { execSync } from "node:child_process";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const el = async (css) => Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0];
const type = async (css, text) => post(`/session/${sid}/element/${await el(css)}/value`, { text });
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await get(`/session/${sid}/screenshot`), "base64"));
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const rows = () => js("return [...document.querySelectorAll('.tab-content:not(.hidden) .pane.focused .xterm-rows')].map(r=>r.innerText).join('\\n')");
const keys = (ks) => post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: ks.flatMap((k) => [{ type: "keyDown", value: k }]).concat([...ks].reverse().map((k) => ({ type: "keyUp", value: k }))) }] });
const MON = process.env.FAKE_USBMON;
const U = process.env.FAKE_USBIPD_STATE, W = process.env.FAKE_WSL;
// usbmon: completion on interrupt IN endpoint 4 of bus 1 device 3: CTAPHID KEEPALIVE, status 2 = UPNEEDED.
const keepalive = (st) => `ffff9a ${Date.now()} C Ii:1:003:4 0:8 64 = 11223344 bb0001${st.toString(16).padStart(2, "0")} 00000000\n`;
try {
  fs.writeFileSync(U, "attached\n"); fs.writeFileSync(W, "on\n"); fs.writeFileSync(W + ".calls", ""); fs.writeFileSync(MON, "");
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
  // Siakap notices the attached key and starts the monitor in WSL (as root, fixed arguments).
  await waitFor("monitor", () => Promise.resolve(fs.readFileSync(W + ".calls", "utf8").includes("-u root --exec cat /sys/kernel/debug/usb/usbmon/0u")), 30000);
  const calls = fs.readFileSync(W + ".calls", "utf8");
  ok("monitor started inside WSL: " + calls.split("\n").filter((l) => l.includes("-u root")).map((l) => "wsl " + l).join(" | "));
  await sleep(6000); // first discovery of the key's endpoints
  // Something in WSL asks the key; it starts blinking.
  fs.appendFileSync(MON, keepalive(1)); // PROCESSING: no alert
  await sleep(1500);
  if (await js("return !!document.querySelector('.key-toast.touch')")) throw new Error("alert on PROCESSING");
  for (let i = 0; i < 5; i++) { fs.appendFileSync(MON, keepalive(2)); await sleep(150); }
  const t = await waitFor("touch toast", () => js("return document.querySelector('.key-toast.touch')?.innerText"), 10000);
  await sleep(300); await shot("wsl-touch");
  const n = await js("return document.querySelectorAll('.key-toast.touch').length");
  if (n !== 1) throw new Error("expected one alert, got " + n);
  ok(`key blinking in WSL -> "${t.replace(/\s+/g, " ")}" (once, not per keepalive)`);
  // Detached: the monitor stops.
  fs.writeFileSync(U, "free\n");
  await waitFor("stopped", () => js("return true"), 1000);
  await sleep(12000);
  const ps = require_ps();
  if (ps.includes("usbmon/0u")) throw new Error("monitor still running after detach");
  ok("detaching the key stops the monitor");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}
function require_ps() { return execSync("ps -eo args").toString(); }

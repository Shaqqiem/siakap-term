// YubiKey: usbipd says attached but WSL can't see it -> warning, Re-attach, and the after-wake notice.
import fs from "node:fs";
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
const U = process.env.FAKE_USBIPD_STATE, W = process.env.FAKE_WSL;
const setU = (v) => fs.writeFileSync(U, v + "\n"), setW = (v) => fs.writeFileSync(W, v + "\n");
const btn = (label) => `[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent===${JSON.stringify(label)})`;
const openKey = async () => {
  await waitFor("idle", () => js("return !document.getElementById('btn-security-key').classList.contains('busy') && !document.querySelector('.modal')"));
  await js("document.getElementById('btn-security-key').click()");
  await waitFor("chooser", () => js("return document.querySelectorAll('.key-row').length"), 20000);
};
try {
  setU("attached"); setW("stale"); fs.writeFileSync(W + ".calls", "");
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");

  // 1. Attached per usbipd, but WSL can't see it.
  await openKey();
  const warn = await js("return document.querySelector('.key-warn')?.innerText || ''");
  if (!/Attached, but WSL can.t see it/.test(warn) || !/OracleLinux_9_1/.test(warn)) throw new Error("warning: " + warn);
  const state = await js(`return { picked: document.querySelectorAll('.key-row input:checked').length, re: !${btn("Re-attach")}.disabled && ${btn("Re-attach")}.classList.contains('primary') }`);
  if (state.picked !== 1 || !state.re) throw new Error(JSON.stringify(state));
  await sleep(300); await shot("wsl-stale");
  ok(`the Key window warns: "${warn.replace(/\s+/g, " ").slice(0, 110)}..." and Re-attach is ready`);

  // 2. Re-attach: detach + attach, then WSL sees it.
  await js(`${btn("Re-attach")}.click()`);
  const t = await waitFor("reattached", () => js("return [...document.querySelectorAll('.toast')].map(t=>t.innerText).find(x=>/re-attached/i.test(x))"), 30000);
  if (!/WSL can see the key again/.test(t)) throw new Error(t);
  await sleep(300); await shot("wsl-reattached");
  ok(`Re-attach fixes it: "${t.replace(/\s+/g, " ")}"`);

  // 3. Now healthy.
  await openKey();
  const good = await js("return (document.querySelector('.key-ok')?.innerText || '') + '|' + (document.querySelector('.key-warn') ? 'WARN' : '')");
  if (!/can see the key/.test(good) || /WARN/.test(good)) throw new Error(good);
  await sleep(500); await shot("wsl-ok");
  await js(`${btn("Cancel")}.click()`);
  ok(`healthy: "${good.split("|")[0]}"`);

  // 4. WSL not running: says so; Re-attach off (it would fail); WSL is never started.
  setW("off"); fs.writeFileSync(W + ".calls", "");
  await openKey();
  const off = await js("return document.querySelector('.key-warn')?.innerText || ''");
  if (!/WSL isn.t running/.test(off)) throw new Error(off);
  if (!(await js(`return ${btn("Re-attach")}.disabled && !${btn("Detach")}.disabled`))) throw new Error("buttons");
  await sleep(500); await shot("wsl-not-running");
  await js(`${btn("Cancel")}.click()`);
  const calls = fs.readFileSync(W + ".calls", "utf8");
  if (/--exec/.test(calls)) throw new Error("WSL was asked to run something while not running: " + calls);
  ok("WSL not running: explained, Re-attach disabled, Detach offered, and WSL was never started");

  // No brand names anywhere on screen.
  // 5. After waking from sleep: a notice with a button that opens the Key window.
  setW("stale");
  await waitFor("idle3", () => js("return !document.getElementById('btn-security-key').classList.contains('busy')"));
  await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('debug_simulate_wake').then(()=>cb('ok'),e=>cb(String(e)))");
  const wake = await waitFor("wake toast", () => js("return [...document.querySelectorAll('.key-toast')].map(t=>t.innerText).find(x=>/WSL can.t see it/.test(x))"), 15000);
  await sleep(300); await shot("wsl-after-wake");
  await js("document.querySelector('[data-f=key-fix]').click()");
  await waitFor("chooser from toast", () => js("return !!document.querySelector('.key-warn')"), 20000);
  const page = await js("return document.body.innerText");
  if (/yubi/i.test(page)) throw new Error("brand name on screen: " + page.match(/.{0,40}yubi.{0,40}/i)[0]);
  ok(`after wake: "${wake.replace(/\s+/g, " ").slice(0, 90)}..." and its button opens the Key window`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

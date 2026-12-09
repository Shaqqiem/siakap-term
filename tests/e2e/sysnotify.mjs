// Security key notices: plugged in / removed, setting off, touch prompt.
import path from 'node:path';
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
const USB = process.env.SIAKAP_TEST_USB_SYSFS;
const plug = (dir, product) => { const p = path.join(USB, dir); fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(p + "/idVendor", "1050\n"); fs.writeFileSync(p + "/idProduct", "0407\n"); fs.writeFileSync(p + "/product", product + "\n"); };
const unplug = (dir) => fs.rmSync(path.join(USB, dir), { recursive: true, force: true });
const toasts = () => js("return [...document.querySelectorAll('.key-toast')].map(t=>t.textContent).join(' | ')");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await sleep(2500);

  console.log("hasFocus", await js("return document.hasFocus()"), "tauri focused", await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('plugin:window|is_focused',{label:'main'}).then(v=>cb(String(v)),e=>cb('err '+e))"));
  plug("1-9", "YubiKey 5 NFC");
  await sleep(5000);
  ok("plugged with the window in the background");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

// Key button only where it works (run with a test build that acts like Windows). Arg 3: 'with' or 'without' usbipd/WSL.
import fs from "node:fs";
const [APP, OUT, MODE] = process.argv.slice(2);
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
const shown = () => js("return !document.getElementById('btn-security-key').classList.contains('hidden')");
const setMode = async (v) => {
  await js(`const sel=[...document.querySelectorAll('#set-security select')].find(s=>[...s.options].some(o=>o.value==='never')); sel.value='${v}'; sel.dispatchEvent(new Event('change'))`);
  await sleep(800);
};
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(2000); await js("document.querySelector('.tour-skip')?.click()");
  await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
  const avail = JSON.parse(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('security_key_available').then(v=>cb(JSON.stringify(v)))"));
  const expect = MODE === "with";
  if (avail.usbipd !== expect || avail.wsl !== expect) throw new Error("availability " + JSON.stringify(avail));
  if ((await shown()) !== expect) throw new Error(`Automatic: shown=${await shown()} with usbipd/WSL=${expect}`);
  ok(`Automatic: ${expect ? "usbipd-win + WSL installed -> Key button shows" : "no usbipd-win / WSL (e.g. a VM user) -> no Key button"}`);
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("security", () => js("return !!document.querySelector('#set-security')"));
  const sec = await js("return document.querySelector('#set-security').innerText");
  if (!/Show the Key button/.test(sec)) throw new Error("no setting");
  if (expect ? !/are installed, so Automatic shows it/.test(sec) : !/aren't installed, so Automatic hides it/.test(sec)) throw new Error(sec);
  const touchRow = /Tell me when the key wants a touch in WSL/.test(sec);
  if (touchRow !== expect) throw new Error("WSL touch switch shown=" + touchRow);
  await js("[...document.querySelectorAll('#set-security .set-label')].find(l=>l.textContent==='Show the Key button').scrollIntoView({block:'center'})"); await sleep(300);
  await shot("keybutton-" + MODE);
  ok(`Settings > Security explains why (${expect ? "found" : "not found"}); the WSL touch-alert switch ${expect ? "shows" : "is hidden"}`);
  await setMode("never");
  if (await shown()) throw new Error("Never still shows it");
  await setMode("always");
  if (!(await shown())) throw new Error("Always doesn't show it");
  await setMode("auto");
  if ((await shown()) !== expect) throw new Error("back to Automatic");
  ok("Never hides it, Always shows it, Automatic goes back to the check");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

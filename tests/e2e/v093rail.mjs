// Rail: Settings closes on a second click; panels collapse and reopen (real clicks).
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
const state = () => js("return {page: document.getElementById('app').classList.contains('page-full'), collapsed: document.getElementById('app').classList.contains('panel-collapsed'), active: [...document.querySelectorAll('.rail button.active')].map(b=>b.dataset.panel).join(',')}");
const realClick = async (css) => { const id = await el(css); await post(`/session/${sid}/element/${id}/click`, {}); await sleep(500); return state(); };
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  let s = await realClick(".rail button[data-panel=settings]");
  if (!s.page || s.active !== "settings") throw new Error("settings didn't open " + JSON.stringify(s));
  s = await realClick(".rail button[data-panel=settings]");
  if (s.page || s.active !== "sessions") throw new Error("second click didn't close settings " + JSON.stringify(s));
  ok("Settings: second click closes it and brings back the Sessions panel");
  await realClick(".rail button[data-panel=sessions]");
  s = await realClick(".rail button[data-panel=settings]");
  s = await realClick(".rail button[data-panel=settings]");
  if (s.page || !s.collapsed) throw new Error("collapsed panel should stay collapsed " + JSON.stringify(s));
  s = await realClick(".rail button[data-panel=sessions]");
  if (s.collapsed || s.active !== "sessions") throw new Error("reopen " + JSON.stringify(s));
  ok("a collapsed panel stays collapsed after Settings, and reopens with one click");
  for (const p of ["sessions", "macros", "sftp"]) {
    await realClick(`.rail button[data-panel=${p}]`);
    if (!(await state()).active.includes(p)) await realClick(`.rail button[data-panel=${p}]`);
    const c = await realClick(`.rail button[data-panel=${p}]`);
    const o = await realClick(`.rail button[data-panel=${p}]`);
    if (!c.collapsed || o.collapsed || o.active !== p) throw new Error(`${p}: ${JSON.stringify([c, o])}`);
  }
  ok("Sessions, Macros and SFTP each collapse and reopen");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

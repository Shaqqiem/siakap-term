// 0.16: desktops like Windows Task View; last terminal row stays visible.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script, args = []) => post(`/session/${sid}/execute/sync`, { script, args });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const el = async (css) => Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0];
const type = async (css, text) => post(`/session/${sid}/element/${await el(css)}/value`, { text });
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await get(`/session/${sid}/screenshot`), "base64"));
const waitFor = async (d, fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(150); } };
const ok = (m) => console.log("PASS " + m);
const CTRL = "\uE009", SHIFT = "\uE008", ENTER = "\uE007", ESC = "\uE00C", DOWN = "\uE015";
const keys = (ks) => post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: ks.flatMap((k) => [{ type: "keyDown", value: k }]).concat([...ks].reverse().map((k) => ({ type: "keyUp", value: k }))) }] });
const termText = () => js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows');return p?p.innerText:''");
const clickText = (sel, text) => js(`const e=[...document.querySelectorAll(arguments[0])].find(x=>x.textContent.trim()===arguments[1]); if(!e) return false; e.click(); return true;`, [sel, text]);
const macroRow = (name) => `[...document.querySelectorAll('#panel-macros .macro-row')].find(r=>r.querySelector('.name').firstChild.textContent===${JSON.stringify(name)})`;
const focusTerm = () => js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
const clip = async () => JSON.parse(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('clipboard_read').then(t=>cb(JSON.stringify(t)), e=>cb(JSON.stringify('ERR '+e)))"));
const FP = process.argv[4];
const paneTexts = () => js("return [...document.querySelectorAll('.tab-content:not(.hidden) .pane .xterm-rows')].map(p=>p.innerText)");
const palette = async (q) => {
  await js("document.getElementById('btn-palette').click()");
  await waitFor("palette", () => js("return !!document.querySelector('.modal .palette-results')"));
  await type(".modal input", q);
  await sleep(150);
  return js("return [...document.querySelectorAll('.modal .palette-result')].map(b=>b.querySelector('.pl-label').textContent)");
};
const save = (patch) => ajs(`const cb=arguments[arguments.length-1]; const I=window.__TAURI_INTERNALS__; I.invoke('settings_get').then(s=>I.invoke('settings_save',{settings:Object.assign(s,${JSON.stringify(patch)})})).then(r=>cb(r),e=>cb({err:String(e)}))`);
const rect = (sel) => js(`const e=document.querySelector(${JSON.stringify(sel)}); if(!e||e.offsetParent===null&&getComputedStyle(e).position!=='fixed') return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}`);
const btn = (label) => `[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent===${JSON.stringify(label)})`;
const toasts = () => js("return [...document.querySelectorAll('.toast')].map(t=>t.textContent)");
const sec = () => js("return document.querySelector('.admin-plugins')?.innerText ?? ''");
const clickIn = (text) => js(`const b=[...document.querySelectorAll('.admin-plugins button')].find(b=>b.textContent===${JSON.stringify(text)}); if(!b) return false; b.click(); return true;`);
const scriptLoads = (id) => ajs(`const cb=arguments[0]; const s=document.createElement('script'); s.src=(navigator.userAgent.includes('Windows')?'http://siakapplugin.localhost/':'siakapplugin://localhost/')+${JSON.stringify(id)}+'.js'; s.onload=()=>cb('load'); s.onerror=()=>cb('error'); document.head.append(s);`);
const ALT = "", LEFT = "", RIGHT = "", UP = "";
const barTabs = () => js("return [...document.querySelectorAll('#tabs .tab')].map(t=>t.querySelector('.tab-title').textContent)");
const deskName = () => js("return document.querySelector('#btn-workspace .ws-name').textContent");
const tv = () => js("return !!document.querySelector('.taskview')");
const center = (sel) => js(`const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.left+r.width/2), Math.round(r.top+r.height/2)]`);
const drag = async (from, to) => {
  const [x1, y1] = await center(from), [x2, y2] = await center(to);
  await post(`/session/${sid}/actions`, { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [
    { type: "pointerMove", x: x1, y: y1, duration: 0 }, { type: "pointerDown", button: 0 },
    { type: "pointerMove", x: x1 + 20, y: y1 + 20, duration: 100 }, { type: "pointerMove", x: x2, y: y2, duration: 300 }, { type: "pointerUp", button: 0 } ] }] });
};
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("tab", async () => (await barTabs()).length === 1);
  await sleep(1500); await focusTerm();
  await keys([..."echo desk-one-marker"]); await keys([ENTER]);
  await waitFor("echo", async () => /desk-one-marker\s*\n.*desk-one-marker|\ndesk-one-marker/.test(await termText()));
  const g = await js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused'); const a=p.getBoundingClientRect(), b=p.querySelector('.xterm-screen').getBoundingClientRect(); return [Math.round(a.bottom), Math.round(b.bottom)]");
  if (g[1] > g[0]) throw new Error("terminal overflows its pane: " + g);
  ok("the terminal's last row stays inside its pane (pane " + g[0] + ", screen " + g[1] + ")");

  await js("document.getElementById('btn-workspace').click()");
  await waitFor("taskview", tv);
  if (!/desk-one-marker/.test(await js("return document.querySelector('.tv-tab .tv-preview').textContent"))) throw new Error("no preview");
  if ((await js("return document.querySelectorAll('.tv-desk:not(.tv-new)').length")) !== 1) throw new Error("desks");
  await shot("taskview-1");
  await js("document.querySelector('.tv-new').click()");
  await waitFor("desk 2", async () => !(await tv()) && (await deskName()) === "Desktop 2" && (await barTabs()).length === 0);
  if (await js("return document.getElementById('empty').classList.contains('hidden')")) throw new Error("no welcome on empty desktop");
  ok("New desktop switches to an empty desktop with its own (empty) tab bar");

  await js("document.getElementById('btn-new-local').click()");
  await waitFor("tab on desk 2", async () => (await barTabs()).length === 1);
  await sleep(1200); await focusTerm();
  await keys([CTRL, ALT, LEFT]);
  await waitFor("desk 1", async () => (await deskName()) === "Desktop 1" && (await barTabs()).length === 1);
  if (!/desk-one-marker/.test(await termText())) throw new Error("desk 1 tab lost its output");
  await keys([CTRL, ALT, RIGHT]);
  await waitFor("desk 2 again", async () => (await deskName()) === "Desktop 2");
  await keys([CTRL, ALT, LEFT]);
  await waitFor("desk 1 again", async () => (await deskName()) === "Desktop 1");
  ok("Ctrl+Alt+Left/Right switch desktops and each keeps its tabs running");

  await keys([CTRL, ALT, UP]);
  await waitFor("taskview 2", tv);
  if ((await js("return document.querySelectorAll('.tv-desk:not(.tv-new)').length")) !== 2) throw new Error("2 desks");
  await shot("taskview-2");
  await drag(".tv-tab", '.tv-desk[data-desk="2"] .tv-desk-main');
  await waitFor("moved", () => js("return document.querySelector('.tv-desk[data-desk=\"2\"] .tv-desk-count')?.textContent==='2 tabs' && document.querySelector('.tv-desk[data-desk=\"1\"] .tv-desk-count')?.textContent==='0 tabs'"));
  await js("document.querySelector('.taskview .tv-top .icon-btn').click()");
  await waitFor("closed", async () => !(await tv()));
  if ((await barTabs()).length !== 0) throw new Error("tab still on desk 1: " + (await barTabs()));
  ok("dragging a tab onto another desktop in the overview moves it there");

  await js("document.getElementById('btn-workspace').click()");
  await waitFor("taskview 3", tv);
  await js('document.querySelector(\'.tv-desk[data-desk="2"] .tv-desk-tools button[aria-label^="Close"]\').click()');
  await waitFor("confirm", () => js("return /Close desktop/.test(document.querySelector('.modal')?.innerText ?? '')"));
  await js(`${btn("Close desktop")}.click()`);
  await waitFor("one desk", () => js("return document.querySelectorAll('.tv-desk:not(.tv-new)').length===1 && document.querySelector('.tv-desk-count').textContent==='2 tabs'"));
  ok("closing a desktop moves its tabs to the next one, nothing is closed");

  await js("document.getElementById('btn-lock').click()");
  await waitFor("locked", () => js("return !document.getElementById('lock').classList.contains('hidden')"));
  if (await tv()) throw new Error("overview stayed open over the lock screen");
  ok("locking closes the overview (it shows terminal text)");
} catch (e) {
  console.log("Error: " + e.message);
  await shot("desk-fail").catch(() => {});
  process.exitCode = 1;
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" }).catch(() => {});
}

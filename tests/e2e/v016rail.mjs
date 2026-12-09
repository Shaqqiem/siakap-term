// 0.16: workspaces = saved desktops; opening one connects every session.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
let sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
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
const seen = () => js("window.__seen ??= new Set(); for (const t of document.querySelectorAll('.toast')) window.__seen.add(t.textContent); if (!window.__obs) { window.__obs = new MutationObserver(() => { for (const t of document.querySelectorAll('.toast')) window.__seen.add(t.textContent); }); window.__obs.observe(document.body, { childList: true, subtree: true }); } return [...window.__seen]");
const PW = "correct horse battery";
const panelText = () => js("return document.querySelector('.plugin-panel')?.textContent ?? ''");
const order = () => js("return [...document.querySelector('.rail').children].filter(x=>x.tagName==='BUTTON'&&x.getBoundingClientRect().height>0).map(x=>x.id||x.dataset.panel?.replace(/^plugin-.*/,'Proxy')||x.dataset.panel).join(',')");
const center = (sel) => js(`const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.left+r.width/2), Math.round(r.top+r.height/2)]`);
const drag = async (from, to) => {
  const [x1, y1] = await center(from), [x2, y2] = await center(to);
  await post(`/session/${sid}/actions`, { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [
    { type: "pointerMove", x: x1, y: y1, duration: 0 }, { type: "pointerDown", button: 0 },
    { type: "pointerMove", x: x1, y: y1 - 10, duration: 50 }, { type: "pointerMove", x: x2, y: y2 - 8, duration: 200 }, { type: "pointerUp", button: 0 }] }] });
};
const unlock = async () => {
  await waitFor("lock or app", () => js("return document.getElementById('lock-submit').textContent==='Unlock' || !document.getElementById('app').classList.contains('hidden')"));
  console.log("AFTER RELOAD", await js("return document.getElementById('app').className+' | '+document.getElementById('lock-submit').textContent+' | focusable:'+(document.getElementById('lock-pass').offsetParent!==null)"));
  if (await js("return document.getElementById('app').classList.contains('hidden')")) { await sleep(1000); await js("const i=document.getElementById('lock-pass'); i.value=arguments[0]; i.dispatchEvent(new Event('input')); document.getElementById('lock-submit').click()", [PW]); }
  await waitFor("proxy button", () => js("return !!document.querySelector('.rail button[data-panel^=plugin-]')"), 15000);
};
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", PW); await type("#lock-pass2", PW);
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click(); document.querySelector('.splash')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()"); await sleep(500);
  await js("[...document.querySelectorAll('.set-nav-item')].find(b=>/Security/.test(b.textContent))?.click()"); await sleep(500);
  await js("document.querySelector('[data-f=plugin-install]').click()");
  await waitFor("warning", () => js("return /AllProxy/.test(document.querySelector('.modal')?.innerText ?? '')"));
  await clickText(".modal button", "Install");
  await waitFor("proxy button", () => js("return !!document.querySelector('.rail button[data-panel^=plugin-]')"), 15000);
  console.log("START", await order());
  if (!/Proxy,(btn-security-key,)?btn-lock$/.test(await order())) throw new Error("default spot: " + await order());
  await drag(".rail button[data-panel^=plugin-]", ".rail button[data-panel=sessions]");
  await sleep(300);
  console.log("DRAGGED", await order());
  if (!/^btn-siakap,Proxy,sessions,/.test(await order())) throw new Error("drag: " + await order());
  ok("dragging a plugin button moves it: " + await order());
  await js("document.querySelector('.rail button[data-panel^=plugin-]').focus()");
  await keys(["", ""]); await sleep(200);
  if (!/^btn-siakap,sessions,Proxy,macros/.test(await order())) throw new Error("alt+down: " + await order());
  ok("Alt+Down moves it one place: " + await order());
  await js("location.reload()"); await sleep(2000);
  await unlock(); await sleep(500);
  if (!/^btn-siakap,sessions,Proxy,macros/.test(await order())) throw new Error("after reload: " + await order());
  await js("document.querySelector('.rail button[data-panel^=plugin-]').click()"); await sleep(300);
  if (await js("return document.querySelector('.plugin-panel').classList.contains('hidden')")) throw new Error("panel didn't open");
  await shot("rail-moved");
  ok("the place is kept after a restart and the button still opens its panel");
} catch (e) {
  console.log("Error: " + e.message);
  await shot("rail-fail").catch(() => {});
  process.exitCode = 1;
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" }).catch(() => {});
}

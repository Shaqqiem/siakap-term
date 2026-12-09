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
const barTabs = () => js("return [...document.querySelectorAll('#tabs .tab')].map(t=>t.querySelector('.tab-title').textContent)");
const deskName = () => js("return document.querySelector('#btn-workspace .ws-name').textContent");
const dots = () => js("return [...document.querySelectorAll('#tabs .tab .dot')].map(d=>d.className)");
const unlock = async (pw) => {
  await waitFor("unlock screen", () => js("return !document.getElementById('lock').classList.contains('hidden') && !!document.getElementById('lock-pass')"));
  await type("#lock-pass", pw + ENTER);
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
};
const PW = "correct horse battery";
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", PW); await type("#lock-pass2", PW);
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()"); await seen();
  const r = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('session_save',{input:{session:{id:'',name:'Lab',folder:'',kind:'ssh',host:'127.0.0.1',port:2222,user:'siakaptest',auth:'password',keyPath:'',shell:'',postConnectMacro:null,serial:{port:'',baud:9600,dataBits:8,parity:'none',stopBits:1,flow:'none'},startupScript:'',startupEnabled:false,startupDir:''},password:'Test-pass-123',clearPassword:false}}).then(()=>cb('ok'),e=>cb('ERR '+JSON.stringify(e)))`);
  if (r !== "ok") throw new Error("save session " + r);
  await js("document.getElementById('btn-lock').click()");
  await unlock(PW); await seen();
  // connect Lab once (trust the host key), next to the start-up bash tab
  await js("const b=document.querySelector('.rail button[data-panel=sessions]'); if(b.getAttribute('aria-pressed')!=='true') b.click()"); await sleep(400);
  await js("const r=document.querySelector('#panel-sessions .row.item'); r.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))");
  await waitFor("host key", () => js("const h=document.querySelector('.modal h2');return h&&/First connection|host key/i.test(h.textContent)"), 20000);
  await clickText(".modal button", "Trust and connect");
  await waitFor("2 tabs connected", async () => { const d = await dots(); return d.length === 2 && d.every((c) => /connected/.test(c)); }, 20000);
  ok("a desktop with a shell tab and a saved SSH session: " + JSON.stringify(await barTabs()));

  await js("document.getElementById('btn-workspace').click()");
  await waitFor("overview", () => js("return !!document.querySelector('.tv-ws-save')"));
  await js("document.querySelector('.tv-ws-save').click()");
  await waitFor("name prompt", () => js("return !!document.querySelector('.modal input')"));
  await type(".modal input", "Lab work" + ENTER);
  await waitFor("saved", async () => (await seen()).some((t) => /Workspace "Lab work" saved/.test(t)) && (await deskName()) === "Lab work");
  ok("Save this desktop as a workspace names the desktop after it");

  await js("[...document.querySelectorAll('#tabs .tab .tab-close')].forEach(b=>b.click())");
  await sleep(600); await js("document.querySelector('.modal button.primary, .modal button.danger')?.click()");
  await waitFor("closed all", async () => (await barTabs()).length === 0);
  await js("document.getElementById('btn-workspace').click()");
  await waitFor("ws card", () => js("return /Lab work/.test(document.querySelector('.tv-ws-list')?.textContent ?? '')"));
  const card = await js("return document.querySelector('.tv-ws .tv-ws-main').textContent");
  if (!/2 tabs, 2 sessions/.test(card)) throw new Error("card " + card);
  await shot("ws-overview");
  await js("document.querySelector('.tv-ws .tv-ws-main').click()");
  await waitFor("reconnected", async () => { const d = await dots(); return d.length === 2 && d.every((c) => /connected/.test(c)); }, 20000);
  if (await js("return !!document.querySelector('.modal')")) throw new Error("asked something on open");
  if ((await deskName()) !== "Lab work") throw new Error("desk " + (await deskName()));
  ok("opening the workspace brings back both tabs and connects them by itself (SSH included): " + JSON.stringify(await barTabs()));
  await js("document.getElementById('btn-workspace').click()");
  await waitFor("ws card 2", () => js("return !!document.querySelector('.tv-ws.open')"));
  await js("document.querySelector('.tv-ws .tv-ws-main').click()");
  await sleep(800);
  if ((await js("return document.querySelectorAll('#tabs .tab').length")) !== 2) throw new Error("opened twice");
  ok("opening a workspace that is already open just switches to it");

  // Start-up: open the workspace when Siakap starts.
  const wsId = await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('workspaces_list').then(l=>cb(l[0].id))");
  const sv = await save({ startupAction: "workspace", startupWorkspace: wsId });
  if (sv?.err) throw new Error(sv.err);
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
  await sleep(1500);
  sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
  const state = await waitFor("app or lock", () => js("return document.getElementById('lock-pass')?.offsetParent ? 'lock' : !document.getElementById('app')?.classList.contains('hidden') ? 'app' : ''"), 20000);
  if (state === "lock") await unlock(PW);
  await waitFor("startup ws", async () => (await deskName()) === "Lab work" && (await dots()).length === 2 && (await dots()).every((c) => /connected/.test(c)), 25000);
  ok("with 'Open a workspace' at start-up, Siakap opens it and connects everything");
} catch (e) {
  console.log("Error: " + e.message);
  await shot("ws-fail").catch(() => {});
  process.exitCode = 1;
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" }).catch(() => {});
}

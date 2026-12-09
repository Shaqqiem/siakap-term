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
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", PW); await type("#lock-pass2", PW);
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click(); document.querySelector('.splash')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()"); await sleep(500);
  await js("[...document.querySelectorAll('.set-nav-item')].find(b=>/Security/.test(b.textContent))?.click()"); await sleep(500);
  await js("document.querySelector('[data-f=plugin-install]').click()");
  await waitFor("warning", () => js("return /AllProxy 1.1/.test(document.querySelector('.modal')?.innerText ?? '')"));
  await seen(); await clickText(".modal button", "Install"); await sleep(1000);
  await js("document.getElementById('btn-lock').click()");
  await waitFor("locked", () => js("return document.getElementById('lock-submit').textContent==='Unlock'"));
  await type("#lock-pass", PW); await js("document.getElementById('lock-submit').click()");
  await waitFor("rail button", () => js("return !!document.querySelector('.rail button[data-panel^=plugin-]')"), 15000);
  const L = () => js("return document.getElementById('app').className + ' | tabs:' + [...document.querySelectorAll('.tabbar .tab')].map(t=>t.textContent.trim()).join(',')");
  console.log("BEFORE", await L());
  await js("document.querySelector('.rail button[data-panel=sessions]').click()"); await sleep(300);
  console.log("AFTER SESSIONS", await L());
  await js("document.querySelector('.rail button[data-panel^=plugin-]').click()");
  await sleep(300); console.log("AFTER PROXY", await L());
  if (!(await js("const p=document.getElementById('panel'); return getComputedStyle(p).visibility==='visible' && p.getBoundingClientRect().width>100 && !document.getElementById('app').classList.contains('page-full')"))) throw new Error("side panel not shown");
  ok("after Settings, lock and unlock, the plugin panel opens beside the terminal");
  await sleep(500);
  console.log("LAYOUT", JSON.stringify(await js("const a=document.getElementById('app'), p=document.getElementById('panel'); return {app:a.className, cols:getComputedStyle(a).gridTemplateColumns, pw:p.getBoundingClientRect().width, vis:getComputedStyle(p).visibility, pp:[...p.children].map(c=>c.id+':'+c.className)}")));
  // Proxy down: nothing listening, PAC not responding.
  await waitFor("down", async () => /nothing listening/.test(await panelText()) && /not responding/.test(await panelText()), 15000);
  await shot("proxy-down");
  ok("down: " + (await panelText()).split("\n").slice(0, 4).join(" | "));
  // Proxy up: a server on 8081 that serves /pac.
  await fetch("http://127.0.0.1:4444/status"); // keep driver alive
  const { spawn } = await import("node:child_process");
  const srv = spawn("python3", ["-m", "http.server", "8081", "--bind", "127.0.0.1", "--directory", process.argv[4]], { stdio: "ignore" });
  await sleep(1500);
  console.log("SERVER", await fetch("http://127.0.0.1:8081/pac").then(r=>r.status, e=>String(e)));
  // console.log("RUN", JSON.stringify(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('plugin_run',{shell:'',command:'echo PATH=$PATH; ss -H; curl --noproxy \'*\' -sS -o /dev/null -w %{http_code} http://127.0.0.1:8081/pac',timeoutSecs:10}).then(r=>cb(r),e=>cb('ERR '+JSON.stringify(e)))")));
  try {
    await waitFor("up", async () => /listening/.test(await panelText()) && !/nothing listening/.test(await panelText()) && /responding/.test(await panelText()) && !/not responding/.test(await panelText()), 20000);
    await shot("proxy-up");
    ok("up: " + (await panelText()).split("\n").slice(0, 4).join(" | "));
    const hover = await js("return document.querySelector('.rail button[data-panel^=plugin-]').title");
    if (!/^AllProxy: (Working|Running, with problems|Port open, service not active)/.test(hover)) throw new Error("hover: " + hover);
    ok("hover: " + hover.replaceAll("\n", " / "));
    const hist = await js("return [...document.querySelectorAll('.plugin-panel ol li')].map(l=>l.textContent)");
    if (hist.length < 2) throw new Error("history: " + JSON.stringify(hist));
    ok("history: " + JSON.stringify(hist));
    if ((await termText()).includes("@@")) throw new Error("typed into the terminal");
    ok("nothing typed into the terminal");
  } finally { srv.kill(); }
} catch (e) { console.log("PANEL", JSON.stringify(await panelText().catch(()=>"")), JSON.stringify(await js("return {loc: location.href, n: document.querySelectorAll('.plugin-panel').length, hidden: document.querySelector('.plugin-panel')?.className, lock: !document.getElementById('lock').classList.contains('hidden'), text: document.querySelector('.plugin-panel')?.textContent?.slice(0,300)}").catch(e=>String(e)))); await shot("proxy-fail"); console.log("TOASTS", JSON.stringify(await seen()), JSON.stringify(await js("return [...document.querySelectorAll('.plugin-list, .toast')].map(x=>x.innerText)"))); throw e; } finally { await fetch(`${D}/session/${sid}`, { method: "DELETE" }); }

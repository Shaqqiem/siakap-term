// 0.11.1: Ctrl+C / Ctrl+V in the terminal, macro warnings.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const toasts = () => js("window.__seen ??= new Set(); for (const t of document.querySelectorAll('.toast')) window.__seen.add(t.textContent); return [...window.__seen]");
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
const bar = () => js("const b=document.getElementById('status-bar'); return b.classList.contains('hidden')?null:b.innerText.replace(/\\s+/g,' ')");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("prompt", async () => /\$\s*$/m.test(await termText()), 15000);
  await sleep(1200);
  const b1 = await bar();
  if (!b1 || !/TERMINAL/.test(b1) || !/UP 00:00:0\d/.test(b1) || !/PANE 1/.test(b1)) throw new Error("local bar " + b1);
  ok("local status bar: " + b1);
  // split: pane 2
  await js("document.getElementById('btn-split-h').click()"); await sleep(600);
  if ((await bar()).includes("PANE 1") === false) throw new Error("slot moved focus");
  await waitFor("empty pane", () => js("return !!document.querySelector('.tab-content:not(.hidden) .pane-slot')"));
  await js("const s=[...document.querySelectorAll('.tab-content:not(.hidden) .slot-body section')].find(x=>x.querySelector('h4').textContent==='New terminal on this PC'); s.querySelector('.slot-item').click()");
  await waitFor("2 prompts", async () => (await paneTexts()).filter((t) => /\$\s*$/m.test(t)).length === 2, 15000);
  await sleep(300);
  const b2 = await bar();
  if (!/PANE 2/.test(b2)) throw new Error("split bar " + b2);
  ok("after split: " + b2);
  await shot("statusbar-local");
  // Saving and opening workspaces: see v016ws.mjs.
  // SSH: round trip measured
  await js("const b=document.querySelector('.rail button[data-panel=sessions]'); if(b.getAttribute('aria-pressed')!=='true') b.click()"); await sleep(400);
  await type("#panel-sessions input[type=search]", "siakaptest@127.0.0.1:2222");
  await waitFor("quick row", () => js("return document.querySelector('#panel-sessions .quick-connect')?.textContent"));
  await type("#panel-sessions input[type=search]", ENTER);
  await waitFor("host key", () => js("const h=document.querySelector('.modal h2');return h&&/First connection|host key/i.test(h.textContent)"), 20000);
  await clickText(".modal button", "Trust and connect");
  await waitFor("password", () => js("return !!document.querySelector('.modal input[type=password]')"), 20000);
  await type(".modal input[type=password]", "Test-pass-123" + ENTER);
  const b3 = await waitFor("rtt", async () => { const v = await bar(); return /RTT \d+ms/.test(v ?? "") && v; }, 20000);
  if (!/^.*SSH.*siakaptest@127\.0\.0\.1:2222/.test(b3)) throw new Error("ssh bar " + b3);
  ok("ssh status bar: " + b3);
  await shot("statusbar-ssh");
} catch (e) { console.log("FAIL " + e.message); await shot("fail").catch(() => {}); }
await fetch(`${D}/session/${sid}`, { method: "DELETE" });

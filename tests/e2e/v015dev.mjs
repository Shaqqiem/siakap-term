// 0.15: developer mode, paste a command to make a rail button or a start-up action.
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
const modalText = () => js("const m=document.querySelector('.modal'); return m? m.innerText : ''");
const btn = (label) => `[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent===${JSON.stringify(label)})`;
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");

  // 1. Off by default: no + button.
  if (!(await js("return document.getElementById('btn-dev-add').classList.contains('hidden')"))) throw new Error("+ shown while off");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return [...document.querySelectorAll('.set-row, .row, label')].some(r=>/Developer mode/.test(r.textContent))"));
  ok("developer mode is off by default and listed in Settings > General");
  const t = await js("const r=[...document.querySelectorAll('label, .set-row, .row')].find(r=>/^\\s*Developer mode/.test(r.textContent)&&r.querySelector('input[type=checkbox]')); const c=r.querySelector('input[type=checkbox]'); if(!c.checked) c.click(); return c.checked");
  if (!t) throw new Error("toggle");
  await waitFor("+ visible", () => js("return !document.getElementById('btn-dev-add').classList.contains('hidden')"));
  await keys([CTRL, "s"]); await sleep(500);
  ok("turning it on shows the + button on the rail");

  // 2. Paste a command, make a rail button.
  await js("document.getElementById('btn-dev-add').click()");
  await waitFor("dialog", () => js("return !!document.querySelector('.dev-add textarea')"));
  await type(".dev-add textarea", "\necho dev-ok-$((6*7))\n");
  await sleep(200);
  const pv = await js("return document.querySelector('.dev-add .pre').textContent");
  if (!/types:\necho dev-ok-\$\(\(6\*7\)\)$/.test(pv)) throw new Error("preview " + JSON.stringify(pv));
  await shot("dev-add");
  await js(`${btn("Add")}.click()`);
  await waitFor("rail btn", () => js("return document.querySelectorAll('#rail-custom .rail-custom-btn').length===1"));
  const label = await js("return document.querySelector('#rail-custom .rail-custom-btn').title");
  if (label !== "echo") throw new Error("name " + label);
  ok("a pasted command becomes a rail button named after its program: " + label);

  // 3. The button opens a terminal tab and types the command.
  const tabsBefore = await js("return document.querySelectorAll('.tab').length");
  await js("document.querySelector('#rail-custom .rail-custom-btn').click()");
  await waitFor("ran", async () => /dev-ok-42/.test(await termText()), 20000);
  if ((await js("return document.querySelectorAll('.tab').length")) !== tabsBefore + 1) throw new Error("no new tab");
  await shot("dev-ran");
  ok("clicking it opens a new tab and runs the command where you can see it");

  // 4. Start-up option sets the start-up session.
  await js("document.getElementById('btn-dev-add').click()");
  await waitFor("dialog2", () => js("return !!document.querySelector('.dev-add textarea')"));
  await type(".dev-add textarea", "echo boot");
  await type(".dev-add input[maxlength]", "Boot thing");
  await js("const c=[...document.querySelectorAll('.dev-add input[type=checkbox]')]; c[0].click(); c[1].click();");
  await js(`${btn("Add")}.click()`);
  const st = await waitFor("startup", async () => { const r = await ajs("const cb=arguments[0]; const I=window.__TAURI_INTERNALS__; Promise.all([I.invoke('settings_get'), I.invoke('sessions_list')]).then(([s,v])=>cb({a:s.startupAction,id:s.startupSession,names:v.sessions.filter(x=>x.id===s.startupSession).map(x=>x.name+'|'+x.rail+'|'+x.folder)}))"); return r.a === "session" && r.names.length ? r : null; });
  if (st.names[0] !== "Boot thing|false|Developer") throw new Error(JSON.stringify(st));
  if ((await js("return document.querySelectorAll('#rail-custom .rail-custom-btn').length")) !== 1) throw new Error("startup-only got a rail button");
  ok("the start-up option makes it the session Siakap opens at start: " + st.names[0]);

  // 5. Right-click > Remove from the rail.
  await js("document.querySelector('#rail-custom .rail-custom-btn').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:40,clientY:300}))");
  await waitFor("menu", () => clickText(".menu button, .menu [role=menuitem]", "Remove from the rail"));
  await waitFor("gone", () => js("return document.querySelectorAll('#rail-custom .rail-custom-btn').length===0"));
  ok("right-click removes it from the rail");
} catch (e) {
  console.log("Error: " + e.message);
  await shot("dev-fail").catch(() => {});
  process.exitCode = 1;
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" }).catch(() => {});
}

// 0.15: in-house plugins (admin only, full access).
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
const CODE = `siakap.addButton({ label: "Force", icon: "key", before: "btn-security-key", onClick: () => { window.__clicks = (window.__clicks || 0) + 1; siakap.toast("forced " + typeof siakap.api.sessionsList); } });
siakap.on("ready", () => { window.__ready = true; });`;
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  if ((await js("return document.querySelectorAll('.plugin-btn').length")) !== 0) throw new Error("plugin buttons before setup");
  await js("localStorage.setItem('siakap.admin','1'); const b=document.getElementById('btn-admin'); b.classList.remove('hidden'); b.click();");
  await waitFor("section", async () => /Turn plugins on/.test(await sec()));
  ok("plugins are off, and only the admin panel offers them");

  await clickIn("Turn plugins on...");
  await waitFor("pw", () => js("return !!document.querySelector('.modal input[type=password]')"));
  await type(".modal input[type=password]", "nope"); await js(`${btn("Turn on")}.click()`);
  await waitFor("refused", async () => (await toasts()).some((t) => /Wrong admin password/.test(t)));
  if (!/Turn plugins on/.test(await sec())) throw new Error("turned on with a wrong password");
  ok("a wrong admin password is refused by the backend");

  await clickIn("Turn plugins on...");
  await waitFor("pw2", () => js("return !!document.querySelector('.modal input[type=password]')"));
  await type(".modal input[type=password]", "test-admin"); await js(`${btn("Turn on")}.click()`);
  await waitFor("on", async () => /Add plugin/.test(await sec()));
  await clickIn("Add plugin...");
  await waitFor("editor", () => js("return !!document.querySelector('.plugin-code')"));
  await type(".plugin-editor input", "Force attach");
  await js(`const c=document.querySelector('.plugin-code'); c.value=${JSON.stringify(CODE)};`);
  await js(`${btn("Save")}.click()`);
  await waitFor("button", () => js("return document.querySelectorAll('.plugin-btn').length===1 && window.__ready===true"));
  if (!(await js("return document.querySelector('.plugin-btn').nextElementSibling.id==='btn-security-key'"))) throw new Error("not above Key");
  await shot("plugin-button");
  ok("a pasted plugin adds a button right above the security key button");

  await js("document.querySelector('.plugin-btn').click()");
  await waitFor("clicked", async () => (await js("return window.__clicks")) === 1 && (await toasts()).some((t) => t === "forced function"));
  ok("the button runs the plugin's code with the full app API");

  await clickIn("Add plugin...");
  await waitFor("editor2", () => js("return !!document.querySelector('.plugin-code')"));
  await type(".plugin-editor input", "Broken one");
  await js(`document.querySelector('.plugin-code').value="setTimeout(() => { throw new Error('boom') }, 50);";`);
  await js(`${btn("Save")}.click()`);
  const te = await waitFor("plugin error", async () => (await toasts()).find((t) => /Plugin "Broken one": .*boom|A plugin hit an error/.test(t)));
  if ((await toasts()).some((t) => /Something went wrong inside Siakap/.test(t))) throw new Error("reported as an app crash");
  ok("an error inside a plugin is reported as a plugin error, not an app crash: " + te);

  const id = await js("return [...document.scripts].find(s=>s.dataset.plugin==='Force attach').src.match(/([0-9a-f]+)\\.js(?:\\?|$)/)[1]");
  if ((await scriptLoads(id)) !== "load") throw new Error("served while on");
  await clickIn("Turn plugins off");
  await waitFor("off", async () => /Turn plugins on/.test(await sec()));
  if ((await scriptLoads(id)) !== "error") throw new Error("still served while off");
  ok("once plugins are off, the backend stops serving their code");
} catch (e) {
  console.log("Error: " + e.message);
  await shot("plug-fail").catch(() => {});
  process.exitCode = 1;
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" }).catch(() => {});
}

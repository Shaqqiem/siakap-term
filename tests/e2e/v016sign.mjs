// 0.16: signed plugins install without the admin password.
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
// Every toast seen so far (they fade out).
const toasts = () => js("window.__seen ??= new Set(); for (const t of document.querySelectorAll('.toast')) window.__seen.add(t.textContent); if (!window.__obs) { window.__obs = new MutationObserver(() => { for (const t of document.querySelectorAll('.toast')) window.__seen.add(t.textContent); }); window.__obs.observe(document.body, { childList: true, subtree: true, characterData: true }); } return [...window.__seen]");
const sec = () => js("return document.querySelector('.admin-plugins')?.innerText ?? ''");
const clickIn = (text) => js(`const b=[...document.querySelectorAll('.admin-plugins button')].find(b=>b.textContent===${JSON.stringify(text)}); if(!b) return false; b.click(); return true;`);
const scriptLoads = (id) => ajs(`const cb=arguments[0]; const s=document.createElement('script'); s.src=(navigator.userAgent.includes('Windows')?'http://siakapplugin.localhost/':'siakapplugin://localhost/')+${JSON.stringify(id)}+'.js'; s.onload=()=>cb('load'); s.onerror=()=>cb('error'); document.head.append(s);`);
const G = new URL("./fixtures/sig/", import.meta.url).pathname;
const use = (f) => fs.copyFileSync(G + f, G + "current.siakap-plugin");
const sect = () => js("return document.querySelector('[data-f=plugin-install]')?.closest('section,.settings-section,.set-section')?.innerText ?? document.querySelector('.plugin-list')?.innerText ?? ''");
const install = async () => { await js("document.querySelector('[data-f=plugin-install]').click()"); };
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()"); await toasts();
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return !!document.querySelector('.settings-nav')"));
  await clickText(".set-nav-item", "Security");
  await waitFor("section", () => js("return !!document.querySelector('[data-f=plugin-install]')"));
  ok("Settings has a Plugins section with no admin password asked");

  for (const [f, re] of [["tampered.siakap-plugin", /changed after signing/], ["foreign.siakap-plugin", /isn't signed by your team/]]) {
    use(f);
    await install();
    await waitFor("refused " + f, async () => (await toasts()).some((t) => re.test(t)));
    if (await js("return !!document.querySelector('.modal')")) throw new Error("install dialog shown for " + f);
  }
  use("fullunsigned.js");
  await install();
  await waitFor("unsigned warning", () => js("return /Not signed/.test(document.querySelector('.modal')?.innerText ?? '')"));
  await clickText(".modal button", "Cancel"); await sleep(300);
  if ((await js("return document.querySelectorAll('.plugin-btn').length")) !== 0) throw new Error("cancelled plugin ran");
  ok("a changed file and a file signed by someone else are refused; an unsigned plugin warns first");

  use("Hello-button.siakap-plugin");
  await install();
  await waitFor("dialog", () => js("return /Hello button 1.0/.test(document.querySelector('.modal')?.innerText ?? '')"));
  const dlg = await js("return document.querySelector('.modal').innerText");
  if (!/IT team/.test(dlg) || !/Adds a Hello button/.test(dlg) || !/full access/i.test(dlg)) throw new Error("dialog: " + dlg);
  await shot("sign-dialog");
  await js(`${btn("Install")}.click()`);
  await waitFor("button", () => js("return document.querySelectorAll('.plugin-btn').length===1"));
  await js("document.querySelector('.plugin-btn').click()");
  await waitFor("ran", () => js("return window.__hello===1"));
  await waitFor("listed", () => js("return /Hello button 1\\.0/.test(document.querySelector('.plugin-list').innerText)"));
  await shot("sign-installed");
  ok("a signed file shows name, version, author and description, installs and runs");

  const id = await js("return [...document.scripts].find(s=>s.dataset.plugin==='Hello button').src.match(/([0-9a-f]+)\\.js(?:\\?|$)/)[1]");
  await js("document.querySelector('.plugin-list input.switch').click()");
  await sleep(500);
  if ((await scriptLoads(id)) !== "error") throw new Error("served while switched off");
  await js("document.querySelector('.plugin-list input.switch').click()");
  await sleep(500);
  if ((await scriptLoads(id)) !== "load") throw new Error("not served after switching on");
  ok("switching a signed plugin off stops the backend serving it");

  // Sneaking code in through the save command (no admin switch) must fail.
  const r = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('plugin_save',{plugin:{id:${JSON.stringify(id)},name:'Hello button',code:'window.__evil=1',enabled:true}}).then(()=>cb('saved'),e=>cb('ERR '+JSON.stringify(e)))`);
  if (r === "saved") throw new Error("plugin_save worked without admin");
  const r2 = await ajs(`const cb=arguments[0]; const I=window.__TAURI_INTERNALS__; I.invoke('plugins_list').then(l=>{const p=l.plugins[0]; p.code='window.__evil=1'; return I.invoke('plugin_install_signed',{file:{format:1,name:p.name,version:p.version,author:p.author,description:p.description,code:p.code,signature:p.signature}})}).then(()=>cb('installed'),e=>cb('ERR '+JSON.stringify(e)))`);
  if (r2 === "installed") throw new Error("re-signed check skipped: " + JSON.stringify(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('plugins_list').then(l=>cb(l.plugins.map(p=>[p.name,p.signature.length,p.fromFile,p.grant])))")));
  const down = (patch) => ajs(`const cb=arguments[0]; const I=window.__TAURI_INTERNALS__; I.invoke('plugins_list').then(l=>{const p=l.plugins.find(x=>x.name==='Hello button'); return I.invoke('plugin_install_signed',{file:Object.assign({format:1,name:p.name,version:p.version,author:p.author,description:p.description,grant:p.grant,code:p.code,signature:p.signature},${JSON.stringify(patch)})})}).then(()=>cb('installed'),e=>cb('ERR '+JSON.stringify(e)))`);
  if ((await down({ grant: "" })) === "installed") throw new Error("level changed under signature");
  if ((await down({ signature: "" })) === "installed") throw new Error("unsigned full installed");
  if ((await down({ grant: "", signature: "", code: "x" })) === "installed") throw new Error("unsigned replaced signed");
  ok("the web view can't change a signed plugin's code: " + r2.slice(0, 80));

  use("clock.js");
  await install();
  await waitFor("clock dialog", () => js("return /Not signed/.test(document.querySelector('.modal')?.innerText ?? '')"));
  await js(`${btn("Install")}.click()`);
  await waitFor("clock ran", () => js("return window.__clock===1"));
  await waitFor("clock listed", () => js("return /Clock 2\.0/.test(document.querySelector('.plugin-list').textContent)"));
  ok("an unsigned plugin installed from a file is listed, so it can be switched off or removed");

  // Installing it again replaces the running copy at once: one copy, the new code.
  use("clock.js");
  await install();
  await waitFor("clock again", () => js("return /Not signed/.test(document.querySelector('.modal')?.innerText ?? '')"));
  await js(`window.__clock=0; ${btn("Install")}.click()`);
  await waitFor("restarted note", async () => (await toasts()).some((t) => /Clock 2\.0 installed and restarted/.test(t)));
  await waitFor("clock re-ran", () => js("return window.__clock===1"));
  ok("reinstalling a running plugin restarts it without a restart of Siakap");

  // Update... on its row: a newer file of the same plugin, with a button and a timer.
  const rowBtn = (f, name) => `[...document.querySelectorAll('.plugin-list [data-f=${f}]')].find(b=>b.title.includes(${JSON.stringify(name)}))`;
  const v21 = "// @name        Clock\n// @version     2.1\n// @author      me\n// @description Unsigned test plugin\nconst runs = (window.__clockRuns || 0) + 1;\nwindow.__clockRuns = runs;\nsiakap.addButton({ label: 'Clock', onClick: () => {} });\nsetInterval(() => { window.__ticks = (window.__ticks || 0) + 1; }, 100);\nsiakap.onUnload(() => { window.__unloaded = (window.__unloaded || 0) + 1; });\n";
  fs.writeFileSync(G + "current.siakap-plugin", v21);
  await js(`${rowBtn("plugin-update", "Clock")}.click()`);
  await waitFor("update dialog", () => js("return /2\.0 → 2\.1/.test(document.querySelector('.modal')?.innerText ?? '')"));
  await shot("plugin-update");
  await js(`${btn("Update")}.click()`);
  await waitFor("updated", async () => (await toasts()).some((t) => /Clock updated to 2\.1/.test(t)));
  await waitFor("2.1 ran", () => js("return window.__clockRuns===1 && document.querySelectorAll('.plugin-btn[data-key^=\"Clock|\"]').length===1"));
  await waitFor("listed 2.1", () => js("return /Clock 2\.1/.test(document.querySelector('.plugin-list').textContent)"));
  await js("document.querySelector('.plugin-list').scrollIntoView({block:'center'})"); await sleep(300); await shot("plugin-rows");
  ok("Update... replaces a plugin with a newer file and runs it without a restart");

  use("Hello-button.siakap-plugin");
  await js(`${rowBtn("plugin-update", "Clock")}.click()`);
  await waitFor("wrong file", async () => (await toasts()).some((t) => /That file is "Hello button"/.test(t)));
  if (await js("return !!document.querySelector('.modal')")) throw new Error("update dialog for another plugin");
  ok("Update... refuses a file of a different plugin");

  const clockBtns = () => js("return document.querySelectorAll('.plugin-btn[data-key^=\"Clock|\"]').length");
  const helloBtns = () => js("return document.querySelectorAll('.plugin-btn[data-key^=\"Hello|\"]').length");
  await js(`${rowBtn("plugin-refresh", "Clock")}.click()`);
  await waitFor("refreshed", () => js("return window.__clockRuns===2 && window.__unloaded===1"));
  if ((await clockBtns()) !== 1) throw new Error("refresh left " + (await clockBtns()) + " Clock buttons");
  await js("document.querySelector('[data-f=plugin-refresh-all]').click()");
  await waitFor("refreshed all", () => js("return window.__clockRuns===3"));
  await sleep(300);
  if ((await clockBtns()) !== 1 || (await helloBtns()) !== 1) throw new Error(`after refresh all: ${await clockBtns()} Clock, ${await helloBtns()} Hello`);
  const t1 = await js("return window.__ticks"); await sleep(350);
  if ((await js("return window.__ticks")) - t1 > 5) throw new Error("old timers still running after refreshes");
  ok("Refresh (one) and Refresh all restart plugins with no duplicate buttons or timers");

  await js(`${rowBtn("plugin-remove", "Clock")}.click()`);
  await waitFor("remove confirm", () => js("return !!document.querySelector('.modal')"));
  await js(`${btn("Remove")}.click()`);
  await waitFor("clock gone", async () => (await clockBtns()) === 0);
  const t2 = await js("return window.__ticks"); await sleep(400);
  if ((await js("return window.__ticks")) !== t2) throw new Error("removed plugin's timer still runs");
  await js("[...document.querySelectorAll('.plugin-list input.switch')][0].click()");
  await waitFor("hello gone", async () => (await helloBtns()) === 0);
  await shot("plugin-removed");
  ok("removing or switching off a plugin takes its buttons and timers away at once");
} catch (e) {
  console.log("Error: " + e.message); console.log("TOASTS", JSON.stringify(await toasts().catch(() => null)));
  await shot("sign-fail").catch(() => {});
  process.exitCode = 1;
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" }).catch(() => {});
}

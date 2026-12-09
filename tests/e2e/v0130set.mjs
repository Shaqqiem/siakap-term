// 0.11.1: Ctrl+C / Ctrl+V in the terminal, macro warnings.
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
const vis = (sel) => js(`return [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e=>e.offsetParent!==null).map(e=>e.id||e.textContent.trim())`);
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return document.querySelectorAll('.set-nav-item').length===8"));
  const cats = await js("return [...document.querySelectorAll('.set-nav-item')].map(b=>b.textContent.trim())");
  if (cats.join() !== "General,Terminal,Connections,Appearance,Shortcuts,Security,Backup,About") throw new Error("cats " + cats);
  const g = await vis(".set-section");
  if (g.join() !== "set-startup,set-tabs") throw new Error("general shows " + g);
  await shot("set-general");
  ok("8 categories, General shown by default");

  await clickText(".set-nav-item", "Appearance");
  const a = await vis(".set-section");
  if (a[0] !== "set-appearance") throw new Error("appearance " + a);
  const first = await js("return document.querySelector('#set-appearance > :nth-child(2)').className");
  const cards = await js("return document.querySelectorAll('#set-appearance .theme-card').length");
  if (!first.includes("term-preview") || cards !== 6) throw new Error(`preview ${first} cards ${cards}`);
  await shot("set-appearance");
  ok("Appearance: preview on top, 6 themes, All themes + Edit colours");

  await type(".set-search", "paste");
  await sleep(200);
  const counts = await js("return Object.fromEntries([...document.querySelectorAll('.set-nav-item')].map(b=>[b.dataset.target, b.querySelector('.set-count').classList.contains('hidden')?0:+b.querySelector('.set-count').textContent]))");
  const marks = await js("return document.querySelectorAll('mark.set-hit').length");
  if (!counts.terminal || !counts.connections || !counts.shortcuts || counts.about || marks < 3) throw new Error("search " + JSON.stringify(counts) + " marks " + marks);
  await shot("set-search");
  ok("search spans categories with counts " + JSON.stringify(counts) + " and highlights");
  await js("document.querySelector('.set-search').focus()");
  await keys([""]);
  await sleep(200);
  if (await js("return document.querySelector('.set-search').value || document.querySelectorAll('mark.set-hit').length")) throw new Error("esc did not clear");
  if ((await vis(".set-section"))[0] !== "set-appearance") throw new Error("esc lost category");
  ok("Esc clears search and returns to the category");

  await clickText(".set-nav-item", "Security");
  const pol = await js("return document.querySelector('.host-policy')?.innerText");
  if (!/Changed host keys are always refused/.test(pol)) throw new Error("policy " + pol);
  await clickText(".set-nav-item", "Backup");
  if (!(await js("return !!document.querySelector('[data-f=set-export]') && !!document.querySelector('[data-f=set-import]')"))) throw new Error("backup buttons");
  await shot("set-backup");
  ok("Security shows the fixed host-key line; Backup has export/import");

  // Menu on top
  await clickText(".set-nav-item", "Appearance");
  await js("const r=[...document.querySelectorAll('#set-interface .set-row')].find(r=>r.textContent.includes('Settings menu')); const s=r.querySelector('select'); s.value='top'; s.dispatchEvent(new Event('change'))");
  await waitFor("menu top", () => js("return document.getElementById('panel-settings').classList.contains('menu-top')"));
  await sleep(400);
  await shot("set-top");
  if ((await vis(".set-section"))[0] !== "set-appearance") throw new Error("menu top lost category");
  ok("Settings menu can move to the top");

  // General switches hide badges / status bar
  await clickText(".set-nav-item", "General");
  await js("[...document.querySelectorAll('#set-tabs label.set-row')].find(r=>r.textContent.includes('an icon for each tab')).querySelector('input').click()");
  await waitFor("no badges", () => js("return document.getElementById('app').classList.contains('no-tab-badges')"));
  ok("badge switch applies");
  // Save / Discard
  const get = () => ajs("const cb=arguments[arguments.length-1]; window.__TAURI_INTERNALS__.invoke('settings_get').then(r=>cb(r))");
  const status = () => js("return document.querySelector('.save-status').textContent");
  if ((await get()).tabBadges !== true) throw new Error("badge change saved without Save");
  if ((await status()) !== "Unsaved changes" || await js("return document.querySelector('[data-f=settings-save]').disabled")) throw new Error("status " + await status());
  await js("document.querySelector('[data-f=settings-save]').click()");
  await waitFor("saved", async () => (await get()).tabBadges === false);
  if ((await status()) !== "All changes saved") throw new Error("after save " + await status());
  ok("changes apply live but are kept only on Save");
  await js("[...document.querySelectorAll('#set-tabs label.set-row')].find(r=>r.textContent.includes('an icon for each tab')).querySelector('input').click()");
  await waitFor("badges back", () => js("return !document.getElementById('app').classList.contains('no-tab-badges')"));
  await js("document.querySelector('[data-f=settings-discard]').click()");
  await waitFor("discarded", () => js("return document.getElementById('app').classList.contains('no-tab-badges')"));
  if ((await get()).tabBadges !== false || (await status()) !== "All changes saved") throw new Error("discard");
  ok("Discard puts back the saved settings");
  await js("[...document.querySelectorAll('#set-tabs label.set-row')].find(r=>r.textContent.includes('an icon for each tab')).querySelector('input').click()");
  await js("document.querySelector('[data-page-tab=settings] .tab-close').click()");
  await waitFor("leave prompt", () => js("return document.querySelector('.modal h2')?.textContent==='Save your changes?'"));
  await shot("set-leave");
  await js("document.querySelector('[data-f=leave-save]').click()");
  await waitFor("closed", async () => !(await js("return !!document.querySelector('[data-page-tab=settings]')")) && (await get()).tabBadges === true);
  ok("closing Settings with unsaved changes asks, and Save keeps them");

} catch (e) { await shot("fail").catch(() => {}); throw e; } finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

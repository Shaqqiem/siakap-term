// Tabs, panes, sessions panel and fonts (fixes from user feedback).
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const shot = async (n) => { const v = (await (await fetch(`${D}/session/${sid}/screenshot`)).json()).value; (await import("node:fs")).writeFileSync(`${OUT}/${n}.png`, Buffer.from(v, "base64")); };
// Real pointer input through WebDriver actions.
const drag = async (fromCss, toCss, dx = 0) => {
  const r = await js(`const a=document.querySelector(${JSON.stringify(fromCss)}).getBoundingClientRect(), b=document.querySelector(${JSON.stringify(toCss)}).getBoundingClientRect(); return [a.left+a.width/2|0, a.top+a.height/2|0, b.left+b.width/2|0, b.top+b.height/2|0]`);
  await post(`/session/${sid}/actions`, { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [
    { type: "pointerMove", origin: "viewport", x: r[0], y: r[1] }, { type: "pointerDown", button: 0 },
    { type: "pointerMove", duration: 150, origin: "viewport", x: r[0] + 10, y: r[1] },
    { type: "pointerMove", duration: 300, origin: "viewport", x: r[2] + dx, y: r[3] },
    { type: "pointerUp", button: 0 }] }] });
  await fetch(`${D}/session/${sid}/actions`, { method: "DELETE" }).catch(() => {});
};
const rightClick = (css, shift = false) => js(`const e=document.querySelector(${JSON.stringify(css)}); const r=e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,shiftKey:${shift},clientX:r.left+20,clientY:r.top+10})); return true`);
const menu = () => js("return [...document.querySelectorAll('.menu .menu-item')].map(b=>b.textContent+(b.disabled?' (off)':''))");
const pick = (label) => js(`[...document.querySelectorAll('.menu .menu-item')].find(b=>b.textContent===${JSON.stringify(label)}).click()`);
const panes = () => js("return document.querySelectorAll('.tab-content:not(.hidden) .pane').length");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("document.querySelector('.tour-skip')?.click()");

  // Sessions panel: no Local shells / Serial ports lists.
  const heads = await js("return [...document.querySelectorAll('#panel-sessions h4')].map(x=>x.textContent)");
  if (heads.includes("Local shells") || heads.includes("Serial ports")) throw new Error(JSON.stringify(heads));
  ok("sessions panel no longer lists local shells and serial ports");

  // Split: once per tab.
  await waitFor("startup tab", async () => (await panes()) === 1);
  await js("document.getElementById('btn-split-h').click()"); await sleep(400);
  await js("document.getElementById('btn-split-h').click()"); await sleep(400);
  await js("document.getElementById('btn-split-v').click()"); await sleep(400);
  if ((await panes()) !== 2) throw new Error("panes " + (await panes()));
  ok("split side by side gives 2 panes; clicking split again does nothing");

  // Pane close button and right-click menu.
  if (!(await js("const b=document.querySelector('.tab-content:not(.hidden) .pane .pane-close'); return getComputedStyle(b).display!=='none'"))) throw new Error("no close button");
  await js("document.querySelectorAll('.tab-content:not(.hidden) .pane .pane-close')[1].click()");
  await waitFor("closed pane", async () => (await panes()) === 1);
  ok("each pane has a close button");
  await js("document.getElementById('btn-grid').click()");
  await waitFor("grid", async () => (await panes()) === 4);
  await js("document.getElementById('btn-grid').click()"); await sleep(300);
  if ((await panes()) !== 4) throw new Error("grid twice");
  ok("4-pane grid once; clicking again does nothing");
  // Fill one empty pane with a terminal so the tab has two real panes.
  await js("const s=[...document.querySelectorAll('.tab-content:not(.hidden) .slot-body section')].find(x=>x.querySelector('h4').textContent==='New terminal on this PC'); s.querySelector('.slot-item').click()");
  await waitFor("2 terminals", () => js("return document.querySelectorAll('.tab-content:not(.hidden) .xterm').length===2"));
  await sleep(1500);
  await js("const p=document.querySelector('.tab-content:not(.hidden) .pane'); p.dispatchEvent(new MouseEvent('mousedown',{bubbles:true})); return 1");
  // Put text in the terminal, select all, then the menu offers Copy.
  // Right-click pastes; with a selection it copies.
  await post(`/session/${sid}/execute/async`, { script: "const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('clipboard_write',{text:'echo pasted-by-right-click'}).then(()=>cb(1),e=>cb(String(e)))", args: [] });
  await rightClick(".tab-content:not(.hidden) .pane .xterm-screen");
  await waitFor("pasted", () => js("return document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows').textContent.includes('pasted-by-right-click')"), 5000);
  if (await js("return !!document.querySelector('.menu')")) throw new Error("menu shown on plain right-click");
  ok("right-click pastes into the terminal");
  await rightClick(".tab-content:not(.hidden) .pane .xterm-screen", true);
  let m = await menu();
  if (!m.includes("Copy (off)") || !m.includes("Paste") || !m.some((x) => x.startsWith("Split side by side (off)")) || !m.includes("Close this pane")) throw new Error(JSON.stringify(m));
  await pick("Select all");
  await rightClick(".tab-content:not(.hidden) .pane .xterm-screen", true);
  m = await menu();
  if (!m.includes("Copy")) throw new Error(JSON.stringify(m));
  await js("document.querySelector('.menu').remove()");
  await rightClick(".tab-content:not(.hidden) .pane .xterm-screen");
  await waitFor("copied", () => js("return [...document.querySelectorAll('.toast')].some(t=>t.innerText==='Copied.')"), 5000);
  const clip = await post(`/session/${sid}/execute/async`, { script: "const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('clipboard_read').then(cb,()=>cb(''))", args: [] });
  if (!clip.includes("pasted-by-right-click")) throw new Error("clipboard: " + clip);
  ok("right-click with a selection copies it");
  await rightClick(".tab-content:not(.hidden) .pane .xterm-screen", true);
  await pick("Close this pane");
  await waitFor("3 panes", async () => (await panes()) === 3);
  ok("Shift+right-click in a terminal: Copy (after selecting), Paste, Select all, Close this pane; split is off at 4 panes");
  await shot("panes");

  // Tabs: right-click and reorder. (Close the empty pane first, or + would fill it.)
  await js("document.querySelectorAll('.tab-content:not(.hidden) .pane-slot .pane-close').forEach(b=>b.click())");
  await js("document.getElementById('btn-new-local').click()");
  await waitFor("2 tabs", () => js("return document.querySelectorAll('#tabs .tab').length===2"));
  await rightClick("#tabs .tab:nth-child(2)");
  m = await menu();
  if (!["Rename tab...", "Duplicate tab", "Close tab", "Close other tabs", "Close tabs to the right (off)"].every((x) => m.includes(x))) throw new Error(JSON.stringify(m));
  await pick("Rename tab...");
  await waitFor("rename", () => js("return !!document.querySelector('.modal input')"));
  await js("document.querySelector('.modal input').value=''"); await type(".modal input", "Second");
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Rename').click()");
  await waitFor("renamed", () => js("return document.querySelectorAll('#tabs .tab')[1].textContent.includes('Second')"));
  await drag("#tabs .tab:nth-child(2)", "#tabs .tab:nth-child(1)", -40);
  await waitFor("reordered", () => js("return document.querySelectorAll('#tabs .tab')[0].textContent.includes('Second')"), 5000);
  ok("tabs: right-click menu with rename, and drag to reorder");

  // Sessions: folder, menus, drag into folder.
  await js("document.querySelector('#panel-sessions button[title=\"New folder\"]').click()");
  await waitFor("folder dlg", () => js("return !!document.querySelector('.modal input')"));
  await type(".modal input", "Production");
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Create').click()");
  await waitFor("folder", () => js("return [...document.querySelectorAll('#panel-sessions .folder-head .name')].some(x=>x.textContent==='Production')"));
  await js("[...document.querySelectorAll('#panel-sessions .toolbar button')].find(b=>b.textContent==='+ SSH').click()");
  await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=host]')"));
  await type(".modal [data-f=host]", "10.0.0.5"); await type(".modal [data-f=user]", "admin"); await type(".modal [data-f=name]", "core-sw01");
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Save').click()");
  await waitFor("session row", () => js("return [...document.querySelectorAll('#panel-sessions .row.item .name')].some(x=>x.textContent==='core-sw01')"));
  await rightClick("#panel-sessions .row.item");
  m = await menu();
  if (!["Connect", "Edit...", "Duplicate", "Move to folder...", "Delete"].every((x) => m.includes(x))) throw new Error(JSON.stringify(m));
  await pick("Duplicate");
  await waitFor("dup", () => js("return [...document.querySelectorAll('#panel-sessions .row.item .name')].some(x=>x.textContent==='core-sw01 copy')"));
  await drag("#panel-sessions .session-item .row.item", "#panel-sessions .folder-head");
  await waitFor("moved", () => js("return [...document.querySelectorAll('#panel-sessions .folder-content .row.item .name')].map(x=>x.textContent).length===1"), 5000);
  await rightClick("#panel-sessions .folder-head");
  m = await menu();
  if (!m.includes("New SSH session here") || !m.includes("Rename folder") || !m.includes("Delete folder and its sessions...")) throw new Error(JSON.stringify(m));
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  // Collapse.
  await js("document.querySelector('#panel-sessions .folder-head').click()");
  await waitFor("collapsed", () => js("return !document.querySelector('#panel-sessions .folder-content')"));
  ok("sessions: new folder, right-click menus, duplicate, drag into a folder, collapsible");
  await js("document.querySelector('#panel-sessions .folder-head').click()");
  await shot("sessions");

  // Settings: fonts and default session.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("fonts", () => js("return [...document.querySelectorAll('#panel-settings optgroup')].some(g=>g.label.startsWith('Fixed width'))"));
  const fonts = await js("return [...document.querySelectorAll('#panel-settings optgroup')].map(g=>g.label+': '+g.children.length)");
  const defOpts = await js("return [...document.querySelectorAll('#panel-settings select option')].map(o=>o.textContent).filter(t=>t.startsWith('Session: '))");
  if (!defOpts.length) throw new Error("no sessions in new-tab list");
  ok(`font picker lists installed fonts (${fonts.join(", ")}); new tabs can open a saved session`);
  await shot("settings");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

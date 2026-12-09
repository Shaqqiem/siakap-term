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
const save = (patch) => ajs(`const cb=arguments[arguments.length-1]; const I=window.__TAURI_INTERNALS__; I.invoke('settings_get').then(s=>I.invoke('settings_save',{settings:Object.assign(s,${JSON.stringify(patch)})})).then(r=>cb(r),e=>cb({err:String(e)}))`);
const rect = (sel) => js(`const e=document.querySelector(${JSON.stringify(sel)}); if(!e||e.offsetParent===null&&getComputedStyle(e).position!=='fixed') return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}`);
const setLayout = async (tabsPosition, sidePanel) => {
  // Through the Settings page, so the live apply path is exercised.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return document.querySelectorAll('.set-nav-item').length===8"));
  await clickText(".set-nav-item", "Appearance");
  for (const [label, v] of [["Tabs", tabsPosition], ["Side panel", sidePanel]])
    await js(`const r=[...document.querySelectorAll('#set-interface .set-row')].find(r=>r.querySelector('.set-label')?.textContent===${JSON.stringify(label)}); const s=r.querySelector('select'); s.value=${JSON.stringify(v)}; s.dispatchEvent(new Event('change'))`);
  await js("document.querySelector('[data-f=settings-save]').click()");
  await sleep(300);
  // back to the terminals
  await js("[...document.querySelectorAll('#tabs .tab:not(.page-tab)')][0].click()");
  await sleep(300);
};
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("prompt", async () => /\$\s*$/m.test(await termText()), 15000);
  await js("document.getElementById('btn-new-local').click()"); await sleep(500);
  await js("document.getElementById('btn-new-local').click()"); await sleep(800);
  // open the Sessions panel
  await js("const b=document.querySelector('.rail button[data-panel=sessions]'); b.getAttribute('aria-pressed')!=='true' && b.click()");
  for (const side of ["left", "right"]) for (const pos of ["top", "bottom", "left", "right"]) {
    await setLayout(pos, side);
    const ws = await rect("#workspace"), tabs = await rect("#tabs"), rail = await rect(".rail"), panel = await rect("#panel"), win = await rect("#win-controls");
    const n = await js("return document.querySelectorAll('#tabs .tab:not(.page-tab)').length");
    const where = pos === "top" ? tabs.b <= ws.t + 1 : pos === "bottom" ? tabs.t >= ws.b - 1 : pos === "left" ? tabs.r <= ws.l + 1 : tabs.l >= ws.r - 1;
    if (!where || n !== 3) throw new Error(`${pos}/${side}: tabs ${JSON.stringify(tabs)} ws ${JSON.stringify(ws)} n ${n}`);
    const sideOk = side === "left" ? rail.l === 0 && panel.r <= ws.l + 1 : rail.r >= 1279 && panel.l >= ws.r - 1;
    if (!sideOk) throw new Error(`${pos}/${side}: rail ${JSON.stringify(rail)} panel ${JSON.stringify(panel)}`);
    // Window buttons never cover the panel's content or a tab.
    const head = await rect("#panel-sessions .panel-head");
    if (head && head.t < win.b && head.r > win.l) throw new Error(`${pos}/${side}: window buttons cover the panel head`);
    if (tabs.t < win.b && tabs.r > win.l) throw new Error(`${pos}/${side}: window buttons cover the tabs`);
    // terminal still fits
    const cols = await js("return document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-screen').getBoundingClientRect().width");
    if (cols < 300) throw new Error(`${pos}/${side}: terminal too small ${cols}`);
    await shot(`layout-${pos}-${side}`);
    ok(`tabs ${pos}, side panel ${side}`);
  }
  // Vertical drag: move the first tab below the second (tabs on the right, panel right).
  const titles = () => js("return [...document.querySelectorAll('#tabs .tab:not(.page-tab)')].map(t=>t.dataset.tabId||t.textContent)");
  const before = await titles();
  const [a, b] = await js("return [...document.querySelectorAll('#tabs .tab:not(.page-tab)')].slice(0,2).map(t=>{const r=t.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,h:r.height}})");
  await post(`/session/${sid}/actions`, { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [
    { type: "pointerMove", x: Math.round(a.x), y: Math.round(a.y) }, { type: "pointerDown", button: 0 },
    { type: "pointerMove", x: Math.round(a.x), y: Math.round(a.y + 10), duration: 50 },
    { type: "pointerMove", x: Math.round(b.x), y: Math.round(b.y + b.h * 0.4), duration: 150 }, { type: "pointerUp", button: 0 } ] }] });
  await sleep(400);
  const after = await titles();
  if (after[1] !== before[0]) throw new Error("vertical drag " + JSON.stringify([before, after]));
  ok("tabs drag up and down when listed on the side");
  // Panel resize from the right side
  const w0 = (await rect("#panel")).w;
  const res = await rect("#panel-resizer");
  await post(`/session/${sid}/actions`, { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [
    { type: "pointerMove", x: Math.round(res.l + 2), y: 400 }, { type: "pointerDown", button: 0 },
    { type: "pointerMove", x: Math.round(res.l - 60), y: 400, duration: 150 }, { type: "pointerUp", button: 0 } ] }] });
  await sleep(300);
  const w1 = (await rect("#panel")).w;
  if (!(w1 > w0 + 40)) throw new Error(`resize right panel ${w0} -> ${w1}`);
  ok("right-hand panel grows when dragged left");
  // dock + New tab
  await js("document.getElementById('btn-dock-new').click()"); await sleep(600);
  if ((await js("return document.querySelectorAll('#tabs .tab:not(.page-tab)').length")) !== 4) throw new Error("dock new tab");
  ok("+ New tab in the side tab list");
  // Small window
  await post(`/session/${sid}/window/rect`, { width: 760, height: 520 }).catch(() => {});
  await sleep(600);
  await shot("layout-small");
  const ws = await rect("#workspace");
  if (!ws || ws.w < 200 || ws.h < 200) throw new Error("small window workspace " + JSON.stringify(ws));
  ok("small window keeps a usable terminal");
} catch (e) { await shot("fail").catch(() => {}); throw e; } finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

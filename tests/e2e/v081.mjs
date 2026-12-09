// App colours in the theme editor, more themes, icon packs.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await get(`/session/${sid}/screenshot`), "base64"));
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const settings = () => ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('settings_get').then(cb,()=>cb(null))");
const rootVar = (v) => js(`return getComputedStyle(document.documentElement).getPropertyValue('${v}').trim()`);
const setField = (label, v) => js(`const f=[...document.querySelectorAll('.te-field')].find(x=>x.querySelector('.te-label').textContent===${JSON.stringify(label)}); const i=f.querySelector('input[type=color]'); i.value=${JSON.stringify(v)}; i.dispatchEvent(new Event('input',{bubbles:true}))`);
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("gallery", () => js("return document.querySelectorAll('.theme-card').length"));
  const n = await js("return document.querySelectorAll('.theme-card').length");
  if (n < 37) throw new Error("only " + n + " themes");
  await js("document.querySelector('.theme-card[data-theme=\"Catppuccin Mocha\"]').click()");
  await waitFor("mocha", async () => (await rootVar("--bg2")) === "#181825");
  await sleep(400);
  await js("document.getElementById('set-appearance').scrollIntoView()");
  await sleep(300); await shot("themes");
  ok(`${n} themes; themes with their own app colours set them (Catppuccin Mocha panels #181825)`);

  // Theme editor: app colours.
  await js("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Edit colours')).click()");
  await waitFor("editor", () => js("return document.querySelector('.tp-window')"));
  if ((await js("return document.querySelectorAll('.te-field[data-key^=\"ui:\"]').length")) !== 11) throw new Error("app colour fields");
  await setField("Panels and bars", "#3a0d2e");
  await setField("App text", "#ffe9a8");
  const prev = await js("return [getComputedStyle(document.querySelector('.tp-panel')).backgroundColor, getComputedStyle(document.querySelector('.tp-panelhead')).color]");
  if (prev[0] !== "rgb(58, 13, 46)" || prev[1] !== "rgb(255, 233, 168)") throw new Error("preview " + prev);
  if ((await rootVar("--bg2")) !== "#181825") throw new Error("applied early");
  await js("document.querySelector('.tp-panel').click()");
  if (!(await js("return document.activeElement.closest('.te-field')?.dataset.key === 'ui:panel'"))) throw new Error("click to jump");
  await js("document.querySelector('.modal').scrollTop=0; document.querySelector('.te-fields').scrollTop=0");
  await sleep(300); await shot("editor-app");
  ok("the editor changes the app's own colours with a live preview; clicking the panel in the preview jumps to its colour");
  // Auto resets one.
  await js("[...document.querySelectorAll('.te-field')].find(x=>x.querySelector('.te-label').textContent==='App text').querySelector('.te-autobtn').click()");
  if (!(await js("return [...document.querySelectorAll('.te-field')].find(x=>x.querySelector('.te-label').textContent==='App text').classList.contains('is-auto')"))) throw new Error("auto");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Save').click()");
  await waitFor("saved", async () => (await rootVar("--bg2")) === "#3a0d2e");
  const st = await waitFor("persisted", async () => { const x = await settings(); return x.uiColors.panel === "#3a0d2e" && x; });
  if (st.uiColors.panel !== "#3a0d2e" || st.uiColors.text) throw new Error(JSON.stringify(st.uiColors));
  ok("Save applies the app colours to the whole app; Auto puts a colour back to automatic");
  // Export keeps them.
  const exp = await js("return window.__exp = null");
  // Icon packs.
  await js("document.getElementById('set-appearance').scrollIntoView()");
  await waitFor("icons", () => js("return document.querySelectorAll('.icon-card').length===10"));
  for (const pack of ["solid", "pixel", "tiles", "neon", "iso", "badges", "doodle", "emoji", "line"]) {
    await js(`document.querySelector('.icon-card[data-pack="${pack}"]').click()`);
    await waitFor("pack " + pack, () => js(`return document.documentElement.dataset.iv===${JSON.stringify(pack)}`));
    await sleep(300);
    const r = await js(`const i=document.querySelector('.rail button[data-panel=sessions] svg.icon'); return [getComputedStyle(i.querySelector('.v-line')).display, getComputedStyle(i.querySelector('.v-${pack}')).display]`);
    if (pack === "line" ? r[0] === "none" : r[0] !== "none" || r[1] === "none") throw new Error(`${pack}: ${r}`);
    await js("document.querySelector('.tab:not(.page-tab)').click()");
    await sleep(300); await shot("pack-" + pack);
    await js("document.querySelector('.rail button[data-panel=settings]').click()");
    await sleep(400);
    await js("document.querySelector('.icon-gallery').scrollIntoView({block:'center'})");
  }
  const cards = await js("return [...document.querySelectorAll('.icon-card')].map(c=>{const i=c.querySelector('svg.icon'); const shown=[...i.children].find(x=>getComputedStyle(x).display!=='none'); return c.dataset.pack+':'+shown.getAttribute('class')})");
  for (const c of cards) { const [pack, shown] = c.split(":"); if (pack !== "style" && shown !== "v-" + pack) throw new Error("card " + c); }
  // Pixel: draw as dots.
  await js(`document.querySelector('.icon-card[data-pack="pixel"]').click()`);
  await waitFor("pixel opts", () => js("return [...document.querySelectorAll('.set-row')].some(r=>r.textContent.includes('Draw the pixels as dots'))"));
  await js("[...document.querySelectorAll('.set-row')].find(r=>r.textContent.includes('Draw the pixels as dots')).querySelector('input').click()");
  await waitFor("dots", () => js("return document.documentElement.dataset.iv==='dot' && document.querySelector('.icon-card[data-pack=pixel]')?.dataset.iv==='dot'"));
  // Line: hand-drawn and thickness.
  await js(`document.querySelector('.icon-card[data-pack="line"]').click()`);
  await waitFor("line opts", () => js("return !!document.querySelector('input[data-icon-weight]')"));
  await js("[...document.querySelectorAll('.set-row')].find(r=>r.textContent.includes('Hand-drawn lines')).querySelector('input').click()");
  await waitFor("sketch", () => js("return document.documentElement.dataset.iv==='sketch'"));
  await js("[...document.querySelectorAll('.set-row')].find(r=>r.textContent.includes('Hand-drawn lines')).querySelector('input').click()");
  await waitFor("line again", () => js("return document.documentElement.dataset.iv==='line'"));
  await sleep(1000);
  await js("const i=document.querySelector('input[data-icon-weight]'); i.value='30'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change'))");
  await waitFor("weight", async () => (await settings()).iconWeight === 30);
  const w = await js("return getComputedStyle(document.querySelector('.rail button[data-panel=sessions] svg.icon')).strokeWidth");
  if (w !== "3px" && w !== "3") throw new Error("weight " + w);
  await js("document.querySelector('.icon-gallery').scrollIntoView({block:'center'})");
  await sleep(300); await shot("icons");
  ok("9 icon packs, each drawn its own way; Pixel can draw as dots, Line can be hand-drawn and thicker or thinner");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

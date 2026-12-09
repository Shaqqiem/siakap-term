// Settings tab: sections, search, themes (apply, import, export, save), autosave.
// Run with SIAKAP_TEST_OPEN_FILE=$DIR/wt.json and SIAKAP_TEST_SAVE_DIR=$DIR/save.
import fs from "node:fs";
const [APP, DIR, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const shot = async (n) => { const v = (await (await fetch(`${D}/session/${sid}/screenshot`)).json()).value; fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(v, "base64")); };
const settings = () => ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('settings_get').then(cb, e=>cb(null))");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("document.querySelector('.tour-skip')?.click()");
  await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
  await waitFor("startup tab", () => js("return document.querySelectorAll('#tabs .tab').length===1"));

  // 1. Settings opens as a tab next to the terminals.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings tab", () => js("return !!document.querySelector('#tabs .page-tab.active') && document.querySelectorAll('#panel-settings .set-section').length >= 9"));
  const sections = await js("return [...document.querySelectorAll('.set-nav-item')].map(b=>b.textContent)");
  ok(`Settings opens as a tab with sections: ${sections.join(", ")}`);
  await sleep(500);
  await shot("settings-tab");

  // 2. Search filters rows.
  await type(".set-search", "cursor");
  await sleep(300);
  const visible = await js("return [...document.querySelectorAll('#panel-settings .set-row:not(.hidden)')].map(r=>r.querySelector('.set-label')?.textContent)");
  if (!visible.includes("Cursor shape") || visible.includes("Lock the app")) throw new Error(JSON.stringify(visible));
  await js("const s=document.querySelector('.set-search'); s.value=''; s.dispatchEvent(new Event('input'))");
  ok(`search narrows the list (${visible.join(", ")})`);

  // 3. Pick a theme: applied to terminals and saved.
  await js("document.querySelector('.theme-card[data-theme=\"Dracula\"]').click()");
  await waitFor("dracula saved", async () => (await settings())?.themeName === "Dracula");
  const s1 = await settings();
  if (s1.background !== "#282a36" || s1.palette.length !== 16 || s1.accent !== "#bd93f9") throw new Error(JSON.stringify(s1).slice(0, 300));
  const accent = await js("return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()");
  if (accent !== "#bd93f9") throw new Error("accent " + accent);
  ok("choosing a theme saves it and recolours the terminal and the app accent");

  // 4. Autosave of a toggle and a choice.
  await js("const c=[...document.querySelectorAll('#panel-settings label.check')].find(l=>l.textContent.includes('Blinking cursor')).querySelector('input'); c.click()");
  await js("const r=[...document.querySelectorAll('#panel-settings .set-row')].find(r=>r.textContent.includes('Cursor shape')); const s=r.querySelector('select'); s.value='bar'; s.dispatchEvent(new Event('change'))");
  await waitFor("autosaved", async () => { const s = await settings(); return s.cursorBlink === false && s.cursorStyle === "bar"; });
  ok("changes save automatically (cursor blink off, bar cursor)");

  // 5. Import a Windows Terminal scheme.
  await js("[...document.querySelectorAll('#panel-settings button')].find(b=>b.textContent.includes('Import...')).click()");
  await waitFor("imported", async () => (await settings())?.themeName === "Retro WT");
  const s2 = await settings();
  if (s2.customThemes.length !== 1 || s2.palette[5] !== "#aa00aa") throw new Error(JSON.stringify(s2.customThemes));
  await waitFor("card", () => js("return !!document.querySelector('.theme-card[data-theme=\"Retro WT\"] .badge')"));
  ok("importing a Windows Terminal colour scheme adds it to the themes and applies it");

  // 6. Edit a colour, save as a new theme, export it.
  await js("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Edit colours')).click()");
  await waitFor("editor", () => js("return !!document.querySelector('.tp-window')"));
  await js("const f=[...document.querySelectorAll('.te-field')].find(x=>x.querySelector('.te-label').textContent==='Background').querySelector('input[type=color]'); f.value='#101020'; f.dispatchEvent(new Event('input'))");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Save as...').click()");
  await waitFor("name dialog", () => js("return document.querySelectorAll('.modal').length===2"));
  await js("const i=[...document.querySelectorAll('.modal-backdrop')].pop().querySelector('input'); i.value='Night shift'; i.dispatchEvent(new Event('input'))");
  await js("[...[...document.querySelectorAll('.modal-backdrop')].pop().querySelectorAll('button')].find(b=>b.textContent==='Save').click()");
  await waitFor("saved theme", async () => { const s = await settings(); return s.themeName === "Night shift" && s.customThemes.some((t) => t.name === "Night shift" && t.background === "#101020"); });
  await js("[...document.querySelectorAll('#panel-settings button')].find(b=>b.textContent.includes('Export current')).click()");
  const exported = await waitFor("exported", async () => fs.existsSync(`${DIR}/save/Night shift.json`) && JSON.parse(fs.readFileSync(`${DIR}/save/Night shift.json`, "utf8")));
  if (exported.background !== "#101020" || exported.purple !== "#aa00aa" || exported.name !== "Night shift") throw new Error(JSON.stringify(exported));
  ok("edit a colour, save it as a new theme, export it as a file Windows Terminal can read too");
  await shot("settings-themes");

  // 7. Closing the Settings tab returns to the terminal.
  await js("document.querySelector('#tabs .page-tab .tab-close').click()");
  await waitFor("closed", () => js("return !document.querySelector('#tabs .page-tab') && !document.querySelector('.tab-content').classList.contains('hidden')"));
  ok("closing the Settings tab brings the terminal back");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

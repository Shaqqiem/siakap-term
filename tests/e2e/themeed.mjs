// Theme editor (live preview, Save, Save as) and the rail's siakap button.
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
const setField = (label, v) => js(`const f=[...document.querySelectorAll('.te-field')].find(x=>x.querySelector('.te-label').textContent===${JSON.stringify(label)}); const i=f.querySelector('input[type=color]'); i.value=${JSON.stringify(v)}; i.dispatchEvent(new Event('input',{bubbles:true}))`);
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  // Siakap button.
  if (!(await js("const b=document.getElementById('btn-siakap'); return b && b.getBoundingClientRect().top < document.querySelector('.rail button[data-panel=sessions]').getBoundingClientRect().top && !!b.querySelector('canvas')"))) throw new Error("no siakap button above Sessions");
  for (let i = 0; i < 6; i++) await js("document.getElementById('btn-siakap').click()");
  await sleep(700);
  if (!(await js("return !!document.querySelector('.swim-by')"))) throw new Error("no swim");
  await shot("swim");
  ok("the siakap button sits above Sessions and sends siakap swimming");
  if (!(await js("return getComputedStyle(document.querySelector('.swim-by')).pointerEvents==='none'"))) throw new Error("swim blocks clicks");
  await waitFor("swim ends", () => js("return !document.querySelector('.swim-by')"), 16000);
  ok("the swim doesn't block clicks and goes away by itself");
  // Theme editor.
  const before = (await settings()).background;
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("editor btn", () => js("return [...document.querySelectorAll('button')].some(b=>b.textContent.includes('Edit colours'))"));
  await js("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Edit colours')).click()");
  await waitFor("editor", () => js("return document.querySelector('.tp-window')"));
  await setField("Background", "#2a0a2e");
  await setField("Bright red", "#ff3388");
  const live = await js("return [getComputedStyle(document.querySelector('.tp-term')).backgroundColor, getComputedStyle(document.querySelector('.tp-term [data-c=\"9\"]')).color]");
  if (live[0] !== "rgb(42, 10, 46)" || live[1] !== "rgb(255, 51, 136)") throw new Error("preview not live: " + live);
  if ((await settings()).background !== before) throw new Error("applied before Save");
  await shot("editor");
  ok("the preview changes as you pick, and the app doesn't change until Save");
  // Click the preview's selection to jump to its field.
  await js("document.querySelector('.tp-sel').click()");
  if (!(await js("return document.activeElement.closest('.te-field')?.dataset.key"))) throw new Error("no jump");
  ok("clicking the preview jumps to that colour");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Save').click()");
  await waitFor("saved", async () => (await settings()).background === "#2a0a2e");
  ok(`Save uses the colours (${(await settings()).themeName})`);
  // Save as makes a reusable theme.
  await js("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Edit colours')).click()");
  await waitFor("editor2", () => js("return document.querySelector('.tp-window')"));
  await setField("Text", "#ffe9a8");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Save as...').click()");
  await waitFor("prompt", () => js("return document.querySelectorAll('.modal').length===2"));
  await js("const i=[...document.querySelectorAll('.modal')].pop().querySelector('input'); i.value=''; ");
  await js("const i=[...document.querySelectorAll('.modal-backdrop')].pop().querySelector('input'); i.value='Night Orchid'; i.dispatchEvent(new Event('input'))");
  await js("[...[...document.querySelectorAll('.modal-backdrop')].pop().querySelectorAll('button')].find(b=>b.textContent==='Save').click()");
  await waitFor("saveas", async () => { const s = await settings(); return s.themeName === "Night Orchid" && s.customThemes.some((t) => t.name === "Night Orchid" && t.foreground === "#ffe9a8"); });
  if (!(await js("return !!document.querySelector('.theme-card[data-theme=\"Night Orchid\"]')"))) throw new Error("not in gallery");
  ok("Save as adds a new theme to the gallery and uses it");
  // Editing your own theme: Save updates it in place.
  await js("document.querySelector('.theme-card[data-theme=\"Night Orchid\"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:400,clientY:300}))");
  await js("[...document.querySelectorAll('.menu button, .menu [role=menuitem], .menu div')].find(b=>b.textContent.trim()==='Edit...').click()");
  await waitFor("editor3", () => js("return document.querySelector('.tp-window')"));
  await setField("Cursor", "#00ff99");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Save').click()");
  await waitFor("updated", async () => { const s = await settings(); return s.customThemes.filter((t) => t.name.startsWith("Night Orchid")).length === 1 && s.customThemes.find((t) => t.name === "Night Orchid").cursor === "#00ff99"; });
  ok("Save on your own theme updates it instead of making a copy");
  // Cancel changes nothing.
  await js("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Edit colours')).click()");
  await waitFor("editor4", () => js("return document.querySelector('.tp-window')"));
  await setField("Background", "#ffffff");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Cancel').click()");
  await sleep(600);
  if ((await settings()).background === "#ffffff") throw new Error("cancel applied");
  ok("Cancel leaves everything as it was");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

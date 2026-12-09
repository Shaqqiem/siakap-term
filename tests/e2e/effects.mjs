// 0.7: interactive tour, theme skin, undo/revert, screensaver, splash.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(150); } };
const ok = (m) => console.log("PASS " + m);
const shot = async (n) => { const v = (await (await fetch(`${D}/session/${sid}/screenshot`)).json()).value; fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(v, "base64")); };
const settings = () => ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('settings_get').then(cb, e=>cb(null))");
const realClick = async (css) => {
  const r = await js(`const r=document.querySelector(${JSON.stringify(css)}).getBoundingClientRect(); return [r.left+r.width/2|0, r.top+r.height/2|0]`);
  await post(`/session/${sid}/actions`, { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", origin: "viewport", x: r[0], y: r[1] }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }] }] });
  await fetch(`${D}/session/${sid}/actions`, { method: "DELETE" }).catch(() => {});
};
const kicker = () => js("return document.querySelector('.tour-card .tour-kicker')?.textContent + ' | ' + document.querySelector('.tour-card h3')?.textContent");
try {
  // Splash at start.
  await waitFor("splash", () => js("return !!document.querySelector('.splash')"), 5000);
  const sv = await js("return document.querySelector('.splash-version').textContent");
  await shot("splash");
  await waitFor("splash gone", () => js("return !document.querySelector('.splash')"), 6000);
  ok(`welcome splash shows at start (${sv}) and goes away by itself`);

  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  // The full tour starts for a new install.
  await waitFor("tour", () => js("return !!document.querySelector('.tour-card h3')"), 8000);
  await js("[...document.querySelectorAll('.tour-card button')].find(b=>b.textContent==='Next').click()");
  await waitFor("sessions step", async () => (await kicker()).includes("Sessions"));
  await sleep(500);
  // The highlighted rail button is clickable through the tour, and clicking it moves the tour on.
  const free = await js("const t=document.querySelector('.rail button[data-panel=sessions]'); const r=t.getBoundingClientRect(); const hit=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2); return t.contains(hit)");
  if (!free) throw new Error("highlighted button is covered");
  await realClick(".rail button[data-panel=sessions]");
  await waitFor("advanced", async () => (await kicker()).includes("New terminal"), 5000);
  if (await js("return document.getElementById('app').classList.contains('panel-collapsed')")) throw new Error("click didn't reach the app");
  ok("tour: the highlighted button can be clicked, it really opens the panel, and the tour moves on");
  // Outside the highlight, clicks are blocked.
  const blocked = await js("const hit=document.elementFromPoint(innerWidth/2, innerHeight/2); return hit.classList.contains('tour-block')");
  if (!blocked) throw new Error("outside not blocked");
  // Jump to "Choose what opens at start": Settings opens at that section.
  for (let k = 0; k < 6; k++) {
    if ((await kicker()).includes("Choose what opens")) break;
    await js("[...document.querySelectorAll('.tour-card button')].find(b=>b.textContent==='Next').click()");
    await sleep(500);
  }
  await waitFor("settings step", async () => (await kicker()).includes("Choose what opens") && (await js("return !!document.querySelector('#tabs .page-tab.active') && getComputedStyle(document.querySelector('.tour-ring')).display==='block'")));
  await sleep(600);
  await shot("tour-settings");
  ok("tour: a Settings step opens Settings at the right section and highlights it");
  await js("[...document.querySelectorAll('.tour-card button')].find(b=>b.textContent==='Next').click()");
  await waitFor("serial step", async () => (await kicker()).includes("Serial consoles"));
  await waitFor("serial visible", () => js("const t=document.querySelector('#panel-sessions button[title^=\"Connect a console\"]'); if(!t||!t.offsetParent) return false; const r=t.getBoundingClientRect(); return t.contains(document.elementFromPoint(r.left+r.width/2, r.top+r.height/2)) && !document.querySelector('#tabs .page-tab.active')"));
  await shot("tour-serial");
  ok("tour: the next step leaves Settings and shows + Serial in the Sessions panel (the bug in your screenshot)");
  await js("document.querySelector('.tour-skip').click()");
  await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
  await waitFor("tour gone", () => js("return !document.querySelector('.tour-card')"));

  // Skin: a light theme recolours the app.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings nav", () => js("return !!document.querySelector('.set-nav-item[data-target=appearance]')"));
  await js("document.querySelector('.set-nav-item[data-target=appearance]').click()");
  await js("const b=document.querySelector('[data-f=themes-all]'); b.getAttribute('aria-expanded')!=='true' && b.click()");
  await waitFor("settings", () => js("return !!document.querySelector('.theme-card[data-theme=\"Solarized Light\"]')"));
  await js("document.querySelector('.theme-card[data-theme=\"Solarized Light\"]').click()");
  await waitFor("light skin", () => js("return document.documentElement.classList.contains('skin-light') && getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().startsWith('#f')"));
  await sleep(500);
  await shot("skin-light");
  ok("a light theme turns the whole app light, not just the terminal");

  // Back to a dark theme.
  await js("document.querySelector('.theme-card[data-theme=\"Siakap Dark\"]').click()");
  await waitFor("dark again", async () => (await settings())?.themeName === "Siakap Dark");
  ok("switching back to a dark theme is saved");
  await shot("skin-dark");

  // Screensaver preview: the waking key is swallowed.
  await js("[...document.querySelectorAll('#panel-settings button')].find(b=>b.textContent==='Show it now').click()");
  await waitFor("screensaver", () => js("return !!document.querySelector('canvas.screensaver')"));
  await sleep(1500);
  await shot("screensaver");
  await js("window.__gotKey=0; document.body.addEventListener('keydown',()=>window.__gotKey++)");
  await js("document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'a',bubbles:true,cancelable:true}))");
  await waitFor("screensaver gone", () => js("return !document.querySelector('canvas.screensaver')"));
  if (await js("return window.__gotKey")) throw new Error("waking key leaked");
  ok("screensaver: pixel siakap swim, any key brings the app back, and that key isn't passed on");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

// Glass transparency and blur.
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
const slide = (key, v, commit = true) => js(`const i=document.querySelector('input[data-glass=${key}]'); i.value='${v}'; i.dispatchEvent(new Event('input')); ${commit ? "i.dispatchEvent(new Event('change'));" : ""}`);
const railAlpha = () => js("const m=getComputedStyle(document.querySelector('.rail')).backgroundColor.match(/[\\d.]+/g); return m.length>3?Number(m[3]):1");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("cards", () => js("return document.querySelector('.look-card')"));
  if (await js("return !!document.querySelector('input[data-glass]')")) throw new Error("sliders shown outside Glass");
  await js(`document.querySelector('.look-card[data-look-id="glass"]').click()`);
  await waitFor("sliders", () => js("return document.querySelectorAll('input[data-glass]').length===3"));
  ok("the transparency and blur sliders appear only with the Glass style");
  // Live while dragging, saved on release.
  await sleep(1000); // let the style change finish saving first
  await slide("glassTransparency", 85, false);
  const a85 = await railAlpha();
  if ((await settings()).glassTransparency !== 42) throw new Error("saved while dragging");
  await slide("glassTransparency", 85);
  await waitFor("saved", async () => (await settings()).glassTransparency === 85);
  await slide("glassTransparency", 0);
  await waitFor("saved0", async () => (await settings()).glassTransparency === 0);
  const a0 = await railAlpha();
  if (!(a85 < 0.25 && a0 === 1)) throw new Error(`alpha ${a85} / ${a0}`);
  ok(`transparency changes the glass live (85% → alpha ${a85.toFixed(2)}, 0% → solid) and saves on release`);
  await slide("glassBlur", 0);
  await waitFor("blur saved", async () => (await settings()).glassBlur === 0);
  const bf = await js("const c=getComputedStyle(document.querySelector('.rail')); return c.backdropFilter||c.webkitBackdropFilter");
  if (!bf.includes("blur(0px)")) throw new Error("blur " + bf);
  ok("blur can be turned down to clear glass");
  // Logo size in the rail.
  const logo = await js("const c=document.querySelector('#btn-siakap canvas').getBoundingClientRect(); return [c.width,c.height]");
  if (logo[0] > 32 || logo[1] > 32) throw new Error("logo too big " + logo);
  ok(`the rail logo is icon-sized (${logo[0]}×${logo[1]})`);
  // See-through terminals.
  await slide("glassTransparency", 42); await slide("glassBlur", 30);
  await slide("glassTerminal", 60);
  await waitFor("term saved", async () => (await settings()).glassTerminal === 60);
  await js("document.querySelector('.tab:not(.page-tab)').click()");
  await sleep(400);
  const t = await js("const w=getComputedStyle(document.querySelector('.workspace')); const v=getComputedStyle(document.querySelector('.pane .xterm-scrollable-element')); return [w.backgroundColor, v.backgroundColor, w.backdropFilter||w.webkitBackdropFilter]");
  const wa = Number((t[0].match(/[\d.]+/g) ?? [])[3] ?? 1);
  if (!(wa > 0.3 && wa < 0.5) || !/rgba\(0, 0, 0, 0\)|transparent/.test(t[1]) || !t[2].includes("blur")) throw new Error("terminal not see-through: " + t);
  ok(`terminals are see-through (tint alpha ${wa.toFixed(2)}, blurred backdrop)`);
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "clear; ls --color=always /usr; printf '\\e[31mred \\e[32mgreen \\e[33myellow \\e[34mblue \\e[7m inverse \\e[0m\\n'\n");
  await sleep(1200);
  if (await js("return document.getElementById('app').classList.contains('panel-collapsed')")) await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  for (const v of [0, 30, 60, 85]) {
    await js(`document.documentElement.style.setProperty('--g-term-opacity','${100 - v}%')`);
    await sleep(300);
    await shot(`term-${v}`);
  }
  ok("screenshots at 0%, 30%, 60% and 85%");
  // Other styles keep solid terminals.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("cards2", () => js("return document.querySelector('.look-card')"));
  await js(`document.querySelector('.look-card[data-look-id="standard"]').click()`);
  await sleep(300);
  await js("document.querySelector('.tab:not(.page-tab)').click()");
  await sleep(300);
  const solid = await js("return getComputedStyle(document.querySelector('.pane .xterm-scrollable-element')).backgroundColor");
  if (/rgba\(0, 0, 0, 0\)/.test(solid)) throw new Error("standard transparent");
  ok("other styles keep solid terminals");
  // Remembered for the splash and lock screen.
  const st = await js("return JSON.parse(localStorage.getItem('siakap.skin'))");
  if (st.gt !== 42 || st.gb !== 30 || st.gx !== 60) throw new Error(JSON.stringify(st));
  ok("the values are remembered for the lock screen and splash");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

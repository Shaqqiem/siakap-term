// 0.10.0: update animations in Settings (picker, collapsible list, previews of all 22), the collapsible theme list,
// and the preview panel group.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const el = async (css) => Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0];
const type = async (css, text) => post(`/session/${sid}/element/${await el(css)}/value`, { text });
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await get(`/session/${sid}/screenshot`), "base64"));
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("window.__errs=[]; const o=console.error; console.error=(...a)=>{window.__errs.push(a.map(String).join(' ')); o(...a)}; window.addEventListener('error',e=>window.__errs.push(String(e.message)))");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return !!document.querySelector('#set-about')"));

  // Themes fold, and stay folded across a redraw.
  const th = await js("const d=document.querySelector('#set-appearance details.set-fold[data-fold=themes]'); return d && {open:d.open, n:d.querySelectorAll('.theme-card').length, sum:d.querySelector('summary').textContent}");
  if (!th || !th.open || th.n < 5 || !/^All themes \(\d+\)$/.test(th.sum)) throw new Error("themes fold " + JSON.stringify(th));
  await js("document.querySelector('details[data-fold=themes] > summary').click()"); await sleep(300);
  if (await js("return document.querySelector('details[data-fold=themes] .theme-gallery').offsetParent!==null")) throw new Error("gallery still visible");
  await js("const sel=[...document.querySelectorAll('#set-appearance select')].find(s=>[...s.options].some(o=>o.value==='125')); sel.value='110'; sel.dispatchEvent(new Event('change'))"); await sleep(1200);
  if (await js("return document.querySelector('details[data-fold=themes]').open")) throw new Error("fold reopened after a redraw");
  await js("document.querySelector('details[data-fold=themes] > summary').click()"); await sleep(300);
  ok(`Appearance: "${th.sum}" folds away, and stays folded when Settings redraws`);

  // Users don't see the animations in Settings.
  const about = await js("return document.querySelector('#set-about').innerText");
  if (/Update animation|All update animations|Preview/.test(about)) throw new Error("still in Settings: " + about);
  ok("Settings > About no longer shows the update animation choice or list");
  // The preview panel has them.
  await js("document.getElementById('set-about').scrollIntoView()");
  for (let i = 0; i < 7; i++) await js("document.querySelector('#set-about h2 .icon').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  await waitFor("prompt", () => js("return document.querySelector('.modal input[type=password]')"));
  await type(".modal input[type=password]", process.env.ADMIN_PW ?? "");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Open').click()");
  await waitFor("admin page", () => js("return !!document.querySelector('.admin-page')"));
  const G = "[...document.querySelectorAll('.admin-group')].find(g=>/^Update animations \\(22\\)/.test(g.querySelector('h2').textContent))";
  const grp = await js(`const g=${G}; const s=g?.querySelector('select'); return g && {n:g.querySelectorAll('.admin-buttons button').length, opts:s?.options.length, v:s?.value}`);
  if (!grp || grp.n !== 22 || grp.opts !== 23 || grp.v !== "random") throw new Error("admin group " + JSON.stringify(grp));
  await js(`const s=${G}.querySelector('select'); s.value='koi'; s.dispatchEvent(new Event('change'))`); await sleep(800);
  const saved = JSON.parse(await post(`/session/${sid}/execute/async`, { script: "const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('settings_get').then(s=>cb(JSON.stringify(s.updateAnimation)))", args: [] }));
  if (saved !== "koi") throw new Error("saved " + saved);
  await js(`const s=${G}.querySelector('select'); s.value='random'; s.dispatchEvent(new Event('change'))`); await sleep(800);
  ok("preview panel: Update animations (22), with a picker for this PC's own updates (random by default; saved as \"koi\" when chosen)");
  // Fast clock: 50 ms of animation per frame, as fast as the page can draw.
  await js("let fake=performance.now(); window.requestAnimationFrame=(cb)=>setTimeout(()=>{fake+=50; cb(fake)},0); performance.now=()=>fake; window.cancelAnimationFrame=(id)=>clearTimeout(id);");
  await js(`[...${G}.querySelectorAll('.admin-buttons button')][0].click()`);
  await waitFor("overlay", () => js("return !!document.querySelector('.anim-overlay canvas')"));
  const names = [];
  for (let i = 0; i < 22; i++) {
    await js("window.__caps=new Set(); window.__capObs?.disconnect(); window.__capObs=new MutationObserver(()=>window.__caps.add(document.querySelector('.anim-caption').textContent)); window.__capObs.observe(document.querySelector('.anim-caption'),{childList:true,characterData:true,subtree:true}); window.__caps.add(document.querySelector('.anim-caption').textContent)");
    const name = await js("return document.querySelector('.anim-title').textContent");
    // Wait for a full loop: installing -> ... -> the window, then back to installing.
    const caps = await waitFor("loop " + name, async () => { const c = await js("return [...window.__caps]"); const inst = c.filter((x) => /Installing your new Siakap/.test(x)); return c.length >= 4 && inst.length >= 2 && c.some((x) => !/Installing/.test(x)) ? c : null; }, 90000);
    const drawn = await js("const c=document.querySelector('.anim-overlay canvas'); const x=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=0;i<x.length;i+=40) if(x[i]+x[i+1]+x[i+2]>30) n++; return n");
    const errs = await js("return window.__errs.filter(e=>/update animation/.test(e))");
    if (errs.length) throw new Error(`${name}: ${errs.join(" | ")}`);
    if (drawn < 50) throw new Error(`${name}: nothing drawn`);
    if (caps.some((c) => /0\.10\.0/.test(c) === false && /Siakap \d/.test(c) && !/0\.10\.0/.test(c))) throw new Error(`${name}: wrong version ${caps}`);
    names.push(name);
    if (i === 4 || i === 15 || i === 21) await shot(`anim-preview-${i}`);
    await js("document.querySelector('.anim-controls button[title^=Next]').click()");
    await sleep(100);
  }
  if (await js("return document.querySelector('.anim-title').textContent") !== names[0]) throw new Error("Next doesn't wrap around");
  ok(`all 22 previews play a whole loop with no drawing errors: ${names.join(", ")}`);
  await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))"); await sleep(300);
  if (await js("return !!document.querySelector('.anim-overlay')")) throw new Error("Esc");
  ok("Esc closes the preview");

  await js("const g=[...document.querySelectorAll('.admin-group')].find(g=>/^Update animations/.test(g.querySelector('h2').textContent)); g.querySelector('input[type=checkbox]').checked=true; const v=g.querySelector('input:not([type])'); v.value='1.2.3'; [...g.querySelectorAll('button')].find(b=>b.textContent==='Kampung').click()");
  await js("window.__caps=new Set(); window.__capObs?.disconnect(); window.__capObs=new MutationObserver(()=>window.__caps.add(document.querySelector('.anim-caption').textContent)); window.__capObs.observe(document.querySelector('.anim-caption'),{childList:true,characterData:true,subtree:true})");
  const caps = await waitFor("pretend install end", async () => { const c = await js("return [...window.__caps]"); return c.some((x) => /real update, the new Siakap window opens now/.test(x)) ? c : null; }, 60000);
  const pcts = caps.map((c) => c.match(/Siakap… (\d+)%/)?.[1]).filter(Boolean).map(Number);
  if (!pcts.includes(100) || !caps.some((c) => /1\.2\.3/.test(c))) throw new Error("pretend " + caps.join(" | "));
  await shot("anim-admin-pretend");
  ok(`preview panel: Update animations (22) with Pretend install; Kampung followed made-up progress to 100% (${pcts.length} steps), then showed version 1.2.3 and ended`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

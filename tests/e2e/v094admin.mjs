// Preview panel: every 0.9 preview button shows what it says.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const el = async (css) => Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0];
const type = async (css, text) => post(`/session/${sid}/element/${await el(css)}/value`, { text });
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await get(`/session/${sid}/screenshot`), "base64"));
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const rows = () => js("return [...document.querySelectorAll('.tab-content:not(.hidden) .pane.focused .xterm-rows')].map(r=>r.innerText).join('\\n')");
const keys = (ks) => post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: ks.flatMap((k) => [{ type: "keyDown", value: k }]).concat([...ks].reverse().map((k) => ({ type: "keyUp", value: k }))) }] });
const press = (label) => js(`const b=[...document.querySelectorAll('.admin-page button')].find(b=>b.textContent===${JSON.stringify(label)}); if(!b) return false; b.click(); return true`);
const closeModal = async () => { await js("const m=[...document.querySelectorAll('.modal')].pop(); if(m){ const c=[...m.querySelectorAll('button')].find(b=>/^(Cancel|Cancel upload|OK|Close)$/.test(b.textContent)); (c||m.querySelector('button')).click(); }"); await sleep(400); };
const backToPreview = async () => { await js("[...document.querySelectorAll('.tab')].find(t=>/Preview/.test(t.textContent))?.click()"); await waitFor("preview tab", () => js("return !!document.querySelector('.admin-page') && document.getElementById('app').classList.contains('page-full')"), 5000); };
const clearToasts = () => js("document.querySelectorAll('.toast').forEach(t=>t.remove())");
const checks = [
  ["Find bar", "const f=document.querySelector('.find-bar'); return !!f && f.offsetParent!==null && !document.getElementById('app').classList.contains('page-full')", async () => { await js("document.querySelector('.find-bar input')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))"); await backToPreview(); }],
  ["Sign-in question (2FA)", "return /deploy@web01.example.com is asking/.test(document.querySelector('.kbd-prompt')?.innerText||'') && document.querySelector('.kbd-prompt input').type==='password'", closeModal],
  ["Sign-in, two questions", "return document.querySelectorAll('.kbd-prompt input').length===2", closeModal],
  ["Touch your security key (box)", "const t=document.querySelector('.touch-notice'); return !!t && t.offsetParent!==null && /Touch your security key/.test(t.innerText)", async () => { await sleep(300); await shot("admin-touchbox"); await backToPreview(); }],
  ["Forwards started", "return [...document.querySelectorAll('.toast')].some(t=>/Forwarding for[\\s\\S]*SOCKS[\\s\\S]*open to the network/.test(t.innerText))", clearToasts],
  ["Port already in use", "return [...document.querySelectorAll('.toast.error')].some(t=>/already in use/.test(t.innerText))", clearToasts],
  ["Jump host sign-in failed", "return [...document.querySelectorAll('.toast.error')].some(t=>/^Jump host/.test(t.innerText))", clearToasts],
  ["Jump host loop", "return /own jump host/.test(document.querySelector('.modal')?.innerText||'')", closeModal],
  ["Folder already on the server", "return /Folder already on the server/.test(document.querySelector('.modal')?.innerText||'') && [...document.querySelectorAll('.modal button')].some(b=>b.textContent==='Merge')", closeModal],
  ["Replace file?", "return [...document.querySelectorAll('.modal button')].some(b=>b.textContent==='Replace')", closeModal],
  ["Delete folder", "return /everything inside it/.test(document.querySelector('.modal')?.innerText||'')", closeModal],
  ["Folder uploaded, some skipped", "return [...document.querySelectorAll('.toast')].some(t=>/Skipped 2/.test(t.innerText))", clearToasts],
  ["Folder downloaded", "return [...document.querySelectorAll('.toast')].some(t=>/Downloaded project/.test(t.innerText))", clearToasts],
  ["Connected", "return [...document.querySelectorAll('.key-toast')].some(t=>/Security key - connected/.test(t.innerText))", clearToasts],
  ["Removed", "return [...document.querySelectorAll('.key-toast')].some(t=>/Security key - removed/.test(t.innerText))", clearToasts],
  ["Attached to WSL", "return [...document.querySelectorAll('.key-toast')].some(t=>/Ready for WSL USB access/.test(t.innerText))", clearToasts],
  ["Back on Windows", "return [...document.querySelectorAll('.key-toast')].some(t=>/Available to Windows again/.test(t.innerText))", clearToasts],
  ["Re-attached", "return [...document.querySelectorAll('.key-toast')].some(t=>/re-attached/.test(t.innerText))", clearToasts],
  ["Touch alert (WSL, FIDO)", "return /Touch your security key/.test(document.querySelector('.key-toast.touch')?.innerText||'')", clearToasts],
  ["Touch alert (WSL, smart card)", "return /smart-card/.test(document.querySelector('.key-toast.touch')?.innerText||'')", clearToasts],
  ["Touch alerts unavailable", "return [...document.querySelectorAll('.key-toast')].some(t=>/Touch alerts for WSL are off/.test(t.innerText))", clearToasts],
  ["After waking: WSL can't see it", "return !!document.querySelector('.key-toast [data-f=key-fix]')", clearToasts],
  ["After waking: WSL not running", "return [...document.querySelectorAll('.key-toast')].some(t=>/isn.t running/.test(t.innerText))", clearToasts],
  ["Key window: WSL can't see it", "return /WSL can.t see it/.test(document.querySelector('.key-warn')?.innerText||'') && document.querySelectorAll('.key-row').length===2", closeModal],
  ["Key window: WSL not running", "return /isn.t running/.test(document.querySelector('.key-warn')?.innerText||'') && [...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Re-attach').disabled", closeModal],
  ["Key window: all fine", "return /can see the key/.test(document.querySelector('.key-ok')?.innerText||'')", closeModal],
  ["Key window: not attached", "return !document.querySelector('.key-warn') && document.querySelectorAll('.key-row').length===2", closeModal],
  ["Real test notification", "return [...document.querySelectorAll('.toast')].some(t=>/Test notification sent/.test(t.innerText))", clearToasts],
  ["Mac layout on", "return document.documentElement.dataset.os==='mac' && document.querySelectorAll('.admin-traffic').length===3 && getComputedStyle(document.getElementById('win-controls')).display==='none'", null],
  ["Back to normal", "return document.documentElement.dataset.os!=='mac' && !document.querySelector('.admin-traffic')", null],
];
const shots = { "Sign-in question (2FA)": "admin-signin", "Key window: WSL can't see it": "admin-keywindow", "Forwards started": "admin-forwards", "Mac layout on": "admin-mac", "Touch alert (WSL, FIDO)": "admin-touch" };
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await sleep(400);
  await js("document.getElementById('set-about').scrollIntoView()");
  for (let i = 0; i < 7; i++) await js("document.querySelector('#set-about h2 .icon').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  await waitFor("prompt", () => js("return [...document.querySelectorAll('.modal h2')].some(h=>h.textContent==='Preview panel')"));
  await waitFor("prompt2", () => js("return document.querySelector('.modal input[type=password]')"));
  await type(".modal input[type=password]", "sohibhensem");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Open').click()");
  await waitFor("admin page", () => js("return !!document.querySelector('.admin-page') && !document.getElementById('btn-admin').classList.contains('hidden')"));
  await waitFor("admin page", () => js("return !!document.querySelector('.admin-page')"));
  const info = await js("return document.querySelector('.admin-info').innerText");
  if (!/Key notices\s+on · touch alerts in WSL on · system notifications on/.test(info) || !/Layout/.test(info)) throw new Error("info: " + info);
  ok("info shows key notice settings and layout");
  // Keep a terminal tab focused behind the panel for the Find bar and the touch box.
  let n = 0;
  for (const [label, test, after] of checks) {
    if (label === "Find bar" || label.startsWith("Touch your security key (box)") || label === "Forwards started" || label === "Port already in use") {
      // These act on the focused terminal: go back to it, then press from a fresh preview tab.
    }
    if (!(await press(label))) throw new Error("no button: " + label);
    await waitFor(label, () => js(test), 8000);
    if (shots[label]) { await sleep(400); await shot(shots[label]); }
    if (after) await after();
    n++;
  }
  if (await js("return /yubi/i.test(document.querySelector('.admin-page').innerText)")) throw new Error("brand name in the preview panel");
  ok(`all ${n} new preview buttons show what they say`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

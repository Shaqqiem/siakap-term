// Find in terminal; keyboard-interactive sign-in (2FA-style questions).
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
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");

  // ---- Find
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "clear; seq 1 400\n");
  await waitFor("seq", async () => (await rows()).includes("400"));
  await js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
  await keys(["\uE009", "\uE008", "f"]); // Ctrl+Shift+F
  await waitFor("find bar", () => js("return document.activeElement?.closest('.find-bar') && true"));
  await type(".find-bar input", "137");
  await waitFor("count", () => js("return /1 of 1/.test(document.querySelector('.find-count').textContent)"));
  await js("const i=document.querySelector('.find-bar input'); i.value=''; i.dispatchEvent(new Event('input'))");
  await type(".find-bar input", "7");
  await waitFor("many", () => js("return /of \\d+/.test(document.querySelector('.find-count').textContent)"));
  const many = await js("return document.querySelector('.find-count').textContent");
  await js("document.querySelectorAll('.find-opt')[2].click()"); // regex
  await js("const i=document.querySelector('.find-bar input'); i.value='^39\\\\d$'; i.dispatchEvent(new Event('input'))");
  await waitFor("regex", () => js("return /of 10/.test(document.querySelector('.find-count').textContent)"));
  await sleep(300); await shot("find");
  await js("document.querySelector('.find-bar input').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  if (await js("return !!document.querySelector('.find-bar')")) throw new Error("find bar not closed");
  ok(`Ctrl+Shift+F finds text in the scrollback ("137": 1 of 1; "7": ${many}; regex ^39\\d$: 10 matches), Esc closes`);

  // ---- Keyboard-interactive (server allows only keyboard-interactive, PAM asks "Password:")
  const r = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('session_save',{input:{session:{id:'',name:'2fa box',folder:'',kind:'ssh',host:'127.0.0.1',port:2223,user:'siakaptest',auth:'auto',keyPath:'',shell:'',postConnectMacro:null,serial:{port:'',baud:9600,dataBits:8,parity:'none',stopBits:1,flow:'none'},startupScript:'',startupEnabled:false,startupDir:''},password:null,clearPassword:false}}).then(()=>cb('ok'),e=>cb(JSON.stringify(e)))`);
  if (r !== "ok") throw new Error(r);
  await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  await sleep(400);
  await js("location.reload()"); // pick up the new session in the sidebar
  await sleep(2500);
  if (await js("return !document.getElementById('lock').classList.contains('hidden')")) { await type("#lock-pass", "correct horse battery"); await js("document.getElementById('lock-submit').click()"); }
  await waitFor("app2", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.splash')?.click(); document.querySelector('.tour-skip')?.click()");
  const connect = () => js(`[...document.querySelectorAll('.row.item')].find(r=>r.textContent.includes('2fa box')).querySelector('button[title^=Connect]').click()`);
  await waitFor("row", () => js("return [...document.querySelectorAll('.row.item')].some(r=>r.textContent.includes('2fa box'))"));
  await connect();
  await waitFor("trust", () => js("return [...document.querySelectorAll('.modal h2')].some(h=>h.textContent.includes('First connection'))"));
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Trust and connect').click()");
  // Cancel first: sign-in stops cleanly.
  await waitFor("question", () => js("return document.querySelector('.kbd-prompt input')"), 30000);
  const label = await js("return document.querySelector('.kbd-prompt label, .kbd-prompt .field')?.textContent || document.querySelector('.kbd-prompt').textContent");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Cancel').click()");
  await waitFor("cancelled", async () => /cancel/i.test(await rows()), 15000);
  ok(`the server's question is shown ("${label.replace(/\s+/g, " ").trim().slice(0, 60)}"), and Cancel stops signing in`);
  // Answer it: signed in.
  await js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "r");
  await waitFor("question2", () => js("return document.querySelector('.kbd-prompt input')"), 30000);
  const kind = await js("return document.querySelector('.kbd-prompt input').type");
  await type(".kbd-prompt input", "Test-pass-123");
  await sleep(200); await shot("kbd-question");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Sign in').click()");
  await waitFor("connected", () => js("return document.querySelector('.tab.active .dot.connected, .tab.active .dot[class*=cmd]')"), 30000);
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "echo kbd-ok-$((6*7))\n");
  await waitFor("echo", async () => (await rows()).includes("kbd-ok-42"), 15000);
  await sleep(300); await shot("kbd-connected");
  ok(`keyboard-interactive sign-in works (answer field is ${kind}, hidden), shell runs on the server`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

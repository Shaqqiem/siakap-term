// 0.16: workspaces = saved desktops; opening one connects every session.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
let sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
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
const PW = "correct horse battery";
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", PW); await type("#lock-pass2", PW);
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  // Open the editor through the UI to check the field, then save with xterm.
  const r = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('session_save',{input:{session:{id:'',name:'Lab',folder:'',kind:'ssh',host:'127.0.0.1',port:2222,user:'siakaptest',auth:'password',keyPath:'',shell:'',postConnectMacro:null,serial:{port:'',baud:9600,dataBits:8,parity:'none',stopBits:1,flow:'none'},startupScript:'',startupEnabled:false,startupDir:'',termType:'xterm'},password:'Test-pass-123',clearPassword:false}}).then(()=>cb('ok'),e=>cb('ERR '+JSON.stringify(e)))`);
  if (r !== "ok") throw new Error("save " + r);
  const bad = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('session_save',{input:{session:{id:'',name:'Bad',folder:'',kind:'ssh',host:'127.0.0.1',port:2222,user:'x',auth:'auto',keyPath:'',shell:'',postConnectMacro:null,serial:{port:'',baud:9600,dataBits:8,parity:'none',stopBits:1,flow:'none'},startupScript:'',startupEnabled:false,startupDir:'',termType:'xterm; rm -rf /'},password:null,clearPassword:false}}).then(()=>cb('ok'),e=>cb('ERR'))`);
  if (bad !== "ERR") throw new Error("bad term type accepted");
  ok("terminal type saved; a non-name is refused");
  await js("document.getElementById('btn-lock').click()");
  await waitFor("locked", () => js("return document.getElementById('lock-submit').textContent==='Unlock'"));
  await type("#lock-pass", PW); await js("document.getElementById('lock-submit').click()");
  await waitFor("unlocked", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await js("const b=document.querySelector('.rail button[data-panel=sessions]'); if(b.getAttribute('aria-pressed')!=='true') b.click()"); await sleep(400);
  // Editor shows it.
  await js("const r=document.querySelector('#panel-sessions .row.item'); r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:100,clientY:100}))"); await sleep(300);
  await js("[...document.querySelectorAll('.menu button, [role=menuitem]')].find(b=>/^Edit/.test(b.textContent.trim()))?.click()");
  await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=term-type]')"));
  const v = await js("return document.querySelector('.modal [data-f=term-type]').value");
  if (v !== "xterm") throw new Error("editor value " + v);
  await js("document.querySelector('.modal [data-f=term-type]').scrollIntoView({block:'center'})"); await shot("term-type");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Cancel').click()"); await sleep(300);
  ok("session editor shows Terminal type: xterm");
  await js("const r=document.querySelector('#panel-sessions .row.item'); r.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))");
  await waitFor("host key", () => js("const h=document.querySelector('.modal h2');return h&&/First connection|host key/i.test(h.textContent)"), 20000);
  await clickText(".modal button", "Trust and connect");
  await waitFor("prompt", async () => (await termText()).includes("siakaptest@"), 20000);
  await focusTerm(); await post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: [..."echo TT=$TERM\n"].flatMap((c) => [{ type: "keyDown", value: c === "\n" ? "" : c }, { type: "keyUp", value: c === "\n" ? "" : c }]) }] });
  await waitFor("TERM", async () => /TT=xterm\s/.test(await termText() + " "), 10000);
  ok("server sees TERM=xterm");
} finally { await fetch(`${D}/session/${sid}`, { method: "DELETE" }); }

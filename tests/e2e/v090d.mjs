// Security key notices: plugged in / removed, setting off, touch prompt.
import path from 'node:path';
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
const USB = process.env.SIAKAP_TEST_USB_SYSFS;
const plug = (dir, product) => { const p = path.join(USB, dir); fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(p + "/idVendor", "1050\n"); fs.writeFileSync(p + "/idProduct", "0407\n"); fs.writeFileSync(p + "/product", product + "\n"); };
const unplug = (dir) => fs.rmSync(path.join(USB, dir), { recursive: true, force: true });
const toasts = () => js("return [...document.querySelectorAll('.key-toast')].map(t=>t.textContent).join(' | ')");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
  await sleep(2500);

  plug("1-3", "YubiKey OTP+FIDO+CCID");
  await waitFor("plug toast", async () => /Security key - connected.*A security key was plugged in/.test(await toasts()), 8000);
  await sleep(300); await shot("key-plugged");
  ok(`plugging in a key shows "${(await toasts()).slice(0, 70)}"`);
  unplug("1-3");
  await waitFor("remove toast", async () => /Security key - removed/.test(await toasts()), 8000);
  ok("unplugging it shows 'Security key - removed'");

  // Settings: the switches exist; turning notices off stops them.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return [...document.querySelectorAll('.set-label')].some(l=>l.textContent==='Tell me about my security key')"));
  await js("[...document.querySelectorAll('.set-label')].find(l=>l.textContent==='Tell me about my security key').scrollIntoView({block:'center'})");
  await sleep(400); await shot("key-settings");
  await js("document.querySelectorAll('.key-toast').forEach(t=>t.remove()); [...document.querySelectorAll('.set-row')].find(r=>r.textContent.includes('Tell me about my security key')).querySelector('input').click()");
  await sleep(800);
  plug("1-4", "YubiKey 5C NFC");
  await sleep(5000);
  if (await toasts()) throw new Error("notice shown while turned off: " + (await toasts()));
  ok("with the setting off, plugging in a key shows nothing");
  await js("[...document.querySelectorAll('.set-row')].find(r=>r.textContent.includes('Tell me about my security key')).querySelector('input').click()");
  await sleep(800);
  unplug("1-4");
  await waitFor("back on", async () => /removed/.test(await toasts()), 8000);
  ok("turned back on, notices come again");

  // Touch prompt while signing in.
  const r = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('session_save',{input:{session:{id:'',name:'key box',folder:'',kind:'ssh',host:'127.0.0.1',port:2222,user:'siakaptest',auth:'auto',keyPath:'',shell:'',postConnectMacro:null,serial:{port:'',baud:9600,dataBits:8,parity:'none',stopBits:1,flow:'none'},startupScript:'',startupEnabled:false,startupDir:''},password:'Test-pass-123',clearPassword:false}}).then(()=>cb('ok'),e=>cb(JSON.stringify(e)))`);
  if (r !== "ok") throw new Error(r);
  await js("location.reload()"); await sleep(2500);
  if (await js("return !document.getElementById('lock').classList.contains('hidden')")) { await type("#lock-pass", "correct horse battery"); await js("document.getElementById('lock-submit').click()"); }
  await waitFor("app2", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.splash')?.click(); document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  await waitFor("row", () => js("return [...document.querySelectorAll('.row.item')].some(r=>r.textContent.includes('key box'))"));
  await js(`[...document.querySelectorAll('.row.item')].find(r=>r.textContent.includes('key box')).querySelector('button[title^=Connect]').click()`);
  await waitFor("touch", () => js("return document.querySelector('.touch-notice')?.textContent"), 10000);
  const tt = await js("return document.querySelector('.touch-notice').textContent");
  await sleep(500); await shot("key-touch");
  await waitFor("touch gone", () => js("return !document.querySelector('.touch-notice')"), 15000);
  ok(`"${tt.slice(0, 60)}..." shows while the key waits, then goes away`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

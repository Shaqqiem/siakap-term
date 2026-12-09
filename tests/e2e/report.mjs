// Report a problem: events are recorded, names are hidden, the report saves.
import fs from "node:fs";
const [APP, SAVE] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("document.querySelector('.tour-skip')?.click()");
  const r = await ajs(`const cb=arguments[0]; const I=window.__TAURI_INTERNALS__.invoke;
    I('session_save',{input:{session:{id:'',name:'Prod DB',folder:'',kind:'ssh',host:'db.example.com',port:22,user:'alice',auth:'auto',keyPath:'',shell:'',postConnectMacro:null,serial:{port:'',baud:9600,dataBits:8,parity:'none',stopBits:1,flow:'none'},startupScript:'',startupEnabled:false,startupDir:''},password:'hunter2secret',clearPassword:false}}).then(()=>cb('ok'),e=>cb('err '+JSON.stringify(e)))`);
  if (r !== "ok") throw new Error(r);
  // Something goes wrong: a console error naming the server, and an uncaught error.
  await js("console.error('could not reach alice@db.example.com at 10.20.30.40'); setTimeout(()=>{throw new Error('kaboom')},0)");
  await sleep(500);
  const crashToast = await js("return [...document.querySelectorAll('.toast')].some(t=>t.textContent.includes('Report a problem'))");
  if (!crashToast) throw new Error("no crash notice");
  ok("an uncaught error points to Report a problem");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("button", () => js("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Report a problem')"));
  await js("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Report a problem').click()");
  await waitFor("dialog", () => js("return document.querySelector('.report textarea')"), 15000);
  await type(".report textarea", "The tab froze after connecting");
  const pre = await js("return document.querySelector('.report-preview').textContent");
  for (const s of ["The tab froze after connecting", "app: 0.", "kaboom", "console.error", "## Settings", "Not included"]) if (!pre.includes(s)) throw new Error("missing " + s + "\n" + pre);
  for (const s of ["db.example.com", "alice", "10.20.30.40", "hunter2secret"]) if (pre.includes(s)) throw new Error("leaked " + s);
  ok("preview has the description, versions, errors and settings, with names and IPs hidden");
  await js("document.querySelector('.report input[type=checkbox]').click()");
  const raw = await js("return document.querySelector('.report-preview').textContent");
  if (!raw.includes("db.example.com") || raw.includes("hunter2secret")) throw new Error("unhide wrong");
  ok("unticking shows names; saved passwords never appear");
  await js("document.querySelector('.report input[type=checkbox]').click()");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent.includes('Save report')).click()");
  const file = await waitFor("saved", async () => { const f = fs.readdirSync(SAVE).find((n) => n.startsWith("siakap-report-")); return f && SAVE + "/" + f; });
  await sleep(300);
  const txt = fs.readFileSync(file, "utf8");
  if (!txt.includes("kaboom") || txt.includes("db.example.com")) throw new Error("bad file");
  ok(`report saved (${txt.length} bytes) with names hidden`);
  console.log("---- sample ----\n" + txt.split("\n").slice(0, 30).join("\n"));
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

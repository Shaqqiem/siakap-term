// Vault without a master password (test protector).
import fs from "node:fs";
const [APP, DATA] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
let sid;
const start = async () => { sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId; };
const stop = async () => { await fetch(`${D}/session/${sid}`, { method: "DELETE" }); await sleep(1500); };
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const vis = (id) => `!document.getElementById('${id}').classList.contains('hidden')`;
const appShown = () => js(`return ${vis("app")}`);
const lockShown = () => js(`return ${vis("lock")}`);
const REM = `${DATA}/remember.json`;
const PW = "my own long password";
try {
  await start();
  await waitFor("create", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  if (!(await js(`return ${vis("lock-nopw")}`))) throw new Error("option not offered");
  await js("const b=document.getElementById('lock-nopw-box'); b.click()");
  if (await js(`return ${vis("lock-pass")} || ${vis("lock-pass2")} || !${vis("lock-nopw-hint")}`)) throw new Error("inputs still shown");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", appShown); await sleep(1200);
  await js("document.querySelector('.tour-skip')?.click()");
  if (!JSON.parse(fs.readFileSync(REM, "utf8")).passwordless) throw new Error("not marked passwordless");
  ok("first launch: tick the box, Create vault, no password asked");

  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return [...document.querySelectorAll('#panel-settings button')].some(b=>b.textContent==='Set a master password')"));
  if (await js("return [...document.querySelectorAll('#panel-settings button')].some(b=>b.textContent==='Change master password') || [...document.querySelectorAll('#panel-settings label.check')].some(l=>l.textContent.includes('Ask for the master'))")) throw new Error("password options shown");
  ok("settings offer 'Set a master password' instead of password options");

  await js("document.getElementById('btn-lock').click()");
  await waitFor("locked", lockShown);
  if (await js(`return ${vis("lock-pass")} || document.getElementById('lock-submit').textContent!=='Open'`)) throw new Error("lock screen asks for a password");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("reopen", appShown);
  ok("Lock shows a one-click Open button");

  await stop(); await start();
  await waitFor("auto", appShown);
  ok("restart opens straight away");

  // Damaged key: error, nothing deleted; repaired key opens again.
  const good = fs.readFileSync(REM, "utf8");
  const f = JSON.parse(good); const b = Buffer.from(f.data, "base64"); b[20] ^= 1; f.data = b.toString("base64"); fs.writeFileSync(REM, JSON.stringify(f));
  await stop(); await start();
  await waitFor("lock", lockShown);
  const hint = await js("return document.getElementById('lock-hint').textContent + '|' + document.getElementById('lock-submit').textContent");
  if (!hint.includes("Nothing was deleted") || !hint.endsWith("|Open") || !fs.existsSync(REM)) throw new Error(hint);
  fs.writeFileSync(REM, good);
  await js("document.getElementById('lock-submit').click()");
  await waitFor("open after repair", appShown);
  ok("a key that can't be read is never deleted; Open works again once it can");

  // Set a password: back to normal.
  await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings2", () => js("return [...document.querySelectorAll('#panel-settings button')].some(b=>b.textContent==='Set a master password')"));
  await js("[...document.querySelectorAll('#panel-settings button')].find(b=>b.textContent==='Set a master password').click()");
  await waitFor("modal", () => js("return document.querySelectorAll('.modal input[type=password]').length===2"));
  await type(".modal .field:nth-of-type(1) input", PW);
  await type(".modal .field:nth-of-type(2) input", PW);
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Set password').click()");
  await waitFor("toast", () => js("return [...document.querySelectorAll('.toast')].some(t=>t.innerText.includes('Master password set'))"));
  if (fs.existsSync(REM)) throw new Error("saved key kept");
  await waitFor("normal settings", () => js("return [...document.querySelectorAll('#panel-settings button')].some(b=>b.textContent==='Change master password')"));
  await stop(); await start();
  await waitFor("lock3", lockShown);
  if (await js("return document.getElementById('lock-submit').textContent") !== "Unlock") throw new Error("not asking");
  await type("#lock-pass", PW); await js("document.getElementById('lock-submit').click()");
  await waitFor("unlocked", appShown);
  ok("setting a master password returns to normal: asked on open, and it works");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

// "Ask for the master password when Siakap opens" toggle (test protector).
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
const PW = "correct horse battery";
const appShown = () => js("return !document.getElementById('app').classList.contains('hidden')");
const lockShown = () => js("return !document.getElementById('lock').classList.contains('hidden')");
const box = "[...document.querySelectorAll('#panel-settings label.check')].find(l=>l.textContent.includes('Ask for the master password')).querySelector('input')";
const openSettings = async () => { await js("document.querySelector('.rail button[data-panel=settings]').click()"); await waitFor("settings", () => js(`return !!(${box})`)); };
const setBox = async (on) => { await js(`const b=${box}; b.checked=${on}; b.dispatchEvent(new Event('change'))`); };
const unlockWith = async (pw) => { await type("#lock-pass", pw); await js("document.getElementById('lock-submit').click()"); await waitFor("unlocked", appShown); };
const REM = `${DATA}/remember.json`;
try {
  await start();
  await waitFor("create", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", PW); await type("#lock-pass2", PW);
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", appShown); await sleep(1200);
  await js("const b=document.querySelector('.tour-skip'); if(b) b.click();");

  // 1. On by default; a wrong password keeps it on.
  await openSettings();
  if (!(await js(`return ${box}.checked && !${box}.disabled`))) throw new Error("not on by default");
  await setBox(false);
  await waitFor("prompt", () => js("return !!document.querySelector('.modal input[type=password]')"));
  await type(".modal input[type=password]", "not my password at all");
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Turn off').click()");
  await waitFor("err", () => js("return [...document.querySelectorAll('.toast')].some(t=>/password/i.test(t.innerText))"));
  if (!(await js(`return ${box}.checked`)) || fs.existsSync(REM)) throw new Error("turned off with a wrong password");
  ok("on by default; a wrong password doesn't turn it off");

  // 2. Correct password turns it off.
  await setBox(false);
  await waitFor("prompt2", () => js("return !!document.querySelector('.modal input[type=password]')"));
  await type(".modal input[type=password]", PW);
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Turn off').click()");
  await waitFor("ok toast", () => js("return [...document.querySelectorAll('.toast')].some(t=>t.innerText.includes('without asking'))"));
  if (!fs.existsSync(REM) || fs.readFileSync(REM, "utf8").includes(PW)) throw new Error("remember file missing or holds the password");
  ok("the master password turns it off; the saved key file doesn't contain the password");

  // 3. Restart: opens straight away.
  await stop(); await start();
  await waitFor("auto open", appShown);
  if (await lockShown()) throw new Error("lock screen shown");
  ok("Siakap opens without the master password");

  // 4. Lock still asks.
  await js("document.querySelector('.tour-skip')?.click()");
  await js("document.getElementById('btn-lock').click()");
  await waitFor("locked", lockShown);
  await unlockWith(PW);
  ok("the Lock button still asks for the master password");

  // 5. Turning it back on deletes the key; restart asks again.
  await openSettings();
  if (await js(`return ${box}.checked`)) throw new Error("box should be off");
  await setBox(true);
  await waitFor("deleted", async () => !fs.existsSync(REM));
  await stop(); await start();
  await waitFor("lock", lockShown);
  await unlockWith(PW);
  ok("turning it back on deletes the saved key, and the password is asked again");

  // 6. A damaged saved key falls back to the password and is removed.
  await openSettings(); await setBox(false);
  await waitFor("prompt3", () => js("return !!document.querySelector('.modal input[type=password]')"));
  await type(".modal input[type=password]", PW);
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Turn off').click()");
  await waitFor("saved", async () => fs.existsSync(REM));
  const f = JSON.parse(fs.readFileSync(REM, "utf8")); const b = Buffer.from(f.data, "base64"); b[20] ^= 1; f.data = b.toString("base64"); fs.writeFileSync(REM, JSON.stringify(f));
  await stop(); await start();
  await waitFor("lock2", lockShown);
  const hint = await js("return document.getElementById('lock-hint').textContent");
  if (!hint.includes("couldn't open") || fs.existsSync(REM)) throw new Error(hint);
  await unlockWith(PW);
  ok("a damaged saved key falls back to the password: " + hint.slice(0, 60) + "...");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

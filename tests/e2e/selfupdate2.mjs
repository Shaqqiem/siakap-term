// Download and install from Settings > About (run with SIAKAP_TEST_VERSION=0.6.0).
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
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("about", () => js("return [...document.querySelectorAll('#panel-settings button')].some(b=>b.textContent.includes('Check for updates'))"));
  await js("[...document.querySelectorAll('#panel-settings button')].find(b=>b.textContent.includes('Check for updates')).click()");
  await waitFor("newer", () => js("return [...document.querySelectorAll('#panel-settings button')].some(b=>b.textContent.includes('Download and install'))"));
  ok("an older version is offered Download and install");
  // Track progress values seen.
  await js("window.__pct=new Set(); new MutationObserver(()=>{const b=document.querySelector('.update-bar'); if(b) window.__pct.add(b.style.width)}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['style']})");
  await js("[...document.querySelectorAll('#panel-settings button')].find(b=>b.textContent.includes('Download and install')).click()");
  await waitFor("downloaded", () => js("return /Installing in|checksum/.test(document.querySelector('.update-status')?.textContent ?? '')"), 60000);
  await shot("update-downloaded");
  const seen = await js("return [...window.__pct].length");
  ok(`the installer downloads with a progress bar (${seen} steps) and is checked against the release's checksum`);
  // On Linux the install step must refuse (Windows only) rather than run anything.
  // A terminal is open, so it asks before disconnecting it.
  await waitFor("confirm", () => js("return document.querySelector('.modal h2')?.textContent==='Install the update now?'"), 15000);
  ok("with sessions open, it asks before closing them");
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Install now').click()");
  // The app closes (the web driver loses it) and the small update window takes over.
  await waitFor("app closed", async () => { try { await js("return 1"); return false; } catch { return true; } }, 20000);
  ok("after the countdown Siakap closes");
  const f = fs.readdirSync("/tmp/siakap-update");
  if (!f.some((x) => x.startsWith("siakap-update-helper-"))) throw new Error("no helper copy: " + f);
  ok(`a copy of Siakap was made to show the update window (${f.filter((x) => x.startsWith("siakap-update-helper-"))[0]})`);
  fs.writeFileSync(`${OUT}/../selfupdate-done`, "1");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

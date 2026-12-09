// 0.10.1: Update access (GitHub token for private releases).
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
const TOKEN = "github_pat_11AAAATEST0000000000_testtokenvalue9wXyZ";
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("row", () => js("return /No token saved/.test(document.querySelector('[data-f=gh-token]')?.closest('.set-row')?.innerText||'')"));
  ok("About > Update access: no token saved yet");
  await type("[data-f=gh-token]", "not a token!"); await js("document.querySelector('[data-f=gh-token-save]').click()");
  await waitFor("error", () => js("return [...document.querySelectorAll('.toast.error')].some(t=>/doesn't look like a GitHub access token/.test(t.innerText))"));
  ok("rejects something that isn't a token");
  await js("document.querySelector('[data-f=gh-token]').value=''"); await type("[data-f=gh-token]", TOKEN);
  await js("document.querySelector('[data-f=gh-token-save]').click()");
  await waitFor("saved", () => js("return /Saved \\(ends in 9wXyZ\\)|Saved \\(ends in wXyZ\\)/.test(document.querySelector('[data-f=gh-token]').closest('.set-row').innerText) && document.querySelector('[data-f=gh-token]').value===''"));
  const leaks = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('settings_get').then(s=>cb(JSON.stringify(s).includes('${TOKEN.slice(0, 20)}')))`);
  if (leaks) throw new Error("token in settings");
  await js("document.querySelector('[data-f=gh-token]').closest('.set-row').scrollIntoView({block:'center'})"); await sleep(300);
  await shot("update-access");
  ok("saves it: shows only 'ends in wXyZ', clears the box, and the token isn't in the settings the web view gets");
  await js("[...document.querySelectorAll('#panel-settings button')].find(b=>b.textContent.includes('Check for updates')).click()");
  await waitFor("checked", () => js("return /latest version|is available/.test(document.querySelector('.update-result')?.innerText||'')"), 30000);
  ok("Check for updates works with it: " + (await js("return document.querySelector('.update-result strong').textContent")));
  await js("document.querySelector('[data-f=gh-token-remove]').click()");
  await waitFor("removed", () => js("return /No token saved/.test(document.querySelector('[data-f=gh-token]').closest('.set-row').innerText) && document.querySelector('[data-f=gh-token-remove]').classList.contains('hidden')"));
  ok("Remove deletes it");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

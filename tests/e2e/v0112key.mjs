// Key button glow: green connected, amber not found, grey not available (test build acting like Windows).
import fs from "node:fs";
const [APP, OUT, MODE, SYS] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const el = async (css) => Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0];
const type = async (css, text) => post(`/session/${sid}/element/${await el(css)}/value`, { text });
const shotEl = async (n) => { const r = await js("const r=document.getElementById('btn-security-key').getBoundingClientRect(); return [r.left|0, r.top|0, r.width|0, r.height|0]"); fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from((await (await fetch(`${D}/session/${sid}/screenshot`)).json()).value, "base64")); fs.writeFileSync(`${OUT}/${n}.json`, JSON.stringify(r)); };
const waitFor = async (d, fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const state = () => js("const b=document.getElementById('btn-security-key'); return {s:b.dataset.keyState, hidden:b.classList.contains('hidden'), title:b.title, color:getComputedStyle(b.querySelector('svg')).color}");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
  if (MODE === "with") {
    const off = await waitFor("amber", async () => { const s = await state(); return s.s === "off" ? s : null; });
    await shotEl("key-amber");
    ok(`no key plugged in: amber (${off.color}), "${off.title}"`);
    fs.mkdirSync(`${SYS}/1-7`, { recursive: true }); fs.writeFileSync(`${SYS}/1-7/idVendor`, "1050\n"); fs.writeFileSync(`${SYS}/1-7/idProduct`, "0407\n");
    const on = await waitFor("green", async () => { const s = await state(); return s.s === "on" ? s : null; }, 8000);
    await shotEl("key-green");
    ok(`key plugged in: green (${on.color}), "${on.title}"`);
    fs.rmSync(`${SYS}/1-7`, { recursive: true });
    await waitFor("amber again", async () => (await state()).s === "off", 8000);
    ok("key removed: back to amber");
  } else {
    await js("document.querySelector('.rail button[data-panel=settings]').click()");
    await waitFor("security", () => js("return !!document.querySelector('#set-security')"));
    await js("const sel=[...document.querySelectorAll('#set-security select')].find(s=>[...s.options].some(o=>o.value==='never')); sel.value='always'; sel.dispatchEvent(new Event('change'))");
    const na = await waitFor("grey", async () => { const s = await state(); return s.s === "na" && !s.hidden ? s : null; });
    await shotEl("key-grey");
    ok(`usbipd-win / WSL not installed (Show the Key button: Always): grey, "${na.title}"`);
  }
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

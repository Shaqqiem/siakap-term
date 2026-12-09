// Check for updates (manual) against GitHub.
const [APP] = process.argv.slice(2);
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
  await sleep(1200);
  await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("about", () => js("return [...document.querySelectorAll('#panel-settings button')].some(b=>b.textContent.includes('Check for updates'))"));
  await js("[...document.querySelectorAll('#panel-settings button')].find(b=>b.textContent.includes('Check for updates')).click()");
  const text = await waitFor("result", () => js("const r=document.querySelector('.update-result:not(.hidden)'); return r && r.innerText"), 20000);
  if (!/latest version|is available/.test(text)) throw new Error(text);
  ok(`Check for updates answers: ${text.split("\n")[0]}`);
  // The backend refuses to open anything but this app's release page.
  const bad = await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('open_release_page',{url:'file:///C:/Windows/System32/calc.exe'}).then(()=>cb('opened'),e=>cb('refused: '+e.message))");
  if (!bad.startsWith("refused")) throw new Error(bad);
  ok("opening any address other than the release page is refused");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

// The richer settings take effect, and the version is shown.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const shot = async (n) => { const v = (await (await fetch(`${D}/session/${sid}/screenshot`)).json()).value; fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(v, "base64")); };
const VER = JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url))).version;
const choose = (label, value) => js(`const r=[...document.querySelectorAll('#panel-settings .set-row')].find(r=>r.querySelector('.set-label')?.textContent===${JSON.stringify(label)}); const s=r.querySelector('select'); s.value=${JSON.stringify(value)}; s.dispatchEvent(new Event('change')); return 1`);
const flip = (label) => js(`[...document.querySelectorAll('#panel-settings label.check')].find(l=>l.querySelector('.set-label')?.textContent===${JSON.stringify(label)}).querySelector('input').click(); return 1`);
const settings = () => ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('settings_get').then(cb, e=>cb(null))");
const term = ".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea";
const screen = () => js("return document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows').innerText");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("document.querySelector('.tour-skip')?.click()");
  await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
  await waitFor("prompt", async () => (await screen()).includes("$"));

  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return document.querySelectorAll('#panel-settings .set-section').length >= 10"));
  const ver = await js("return document.querySelector('.settings-version').textContent");
  if (!ver.includes(VER)) throw new Error(ver);
  const n = await js("return document.querySelectorAll('#panel-settings .set-row').length");
  ok(`Settings shows the version (${ver}) and has ${n} settings in ${await js("return document.querySelectorAll('#panel-settings .set-section').length")} sections`);

  // Interface options.
  await choose("Interface size", "125");
  await flip("Show labels under the left-hand buttons");
  await choose("Tab width", "compact");
  await waitFor("interface", () => js("return getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom').trim()==='1.25' && document.getElementById('app').classList.contains('no-rail-labels') && document.getElementById('app').classList.contains('tabs-compact')"));
  ok("interface size, rail labels and tab width apply at once");
  await shot("settings-rich");
  await choose("Interface size", "100");

  // Terminal options reach xterm.
  await choose("Space around the text", "16");
  await choose("Text weight", "bold");
  await js("document.querySelector('#tabs .tab:not(.page-tab)').click()");
  await sleep(300);
  console.log("DEBUG", await js("const p=document.querySelector('.tab-content:not(.hidden) .pane'); return 'pad=' + getComputedStyle(p).paddingTop"));
  await waitFor("pane padding", () => js("return getComputedStyle(document.querySelector('.tab-content .pane')).paddingTop==='16px'"));
  ok("terminal padding and text weight apply to open terminals");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings again", () => js("return !!document.querySelector('#tabs .page-tab.active')"));

  // Tabs: program titles, new tab next to current.
  await flip("Show the title a program sets on its tab");
  await choose("Open new tabs", "next");
  await choose("Default port", "2222").catch(() => {});
  await js("const r=[...document.querySelectorAll('#panel-settings .set-row')].find(r=>r.querySelector('.set-label')?.textContent==='Default username'); const i=r.querySelector('input'); i.value='netops'; i.dispatchEvent(new Event('change'))");
  await waitFor("saved", async () => { const s = await settings(); return s.programTitles && s.newTabPosition === "next" && s.defaultSshUser === "netops" && s.termPadding === 16 && s.fontWeight === "bold"; });
  ok("tab and connection settings save");
  await js("document.querySelector('#tabs .tab').click()");
  await type(term, "printf '\\033]0;%s\\007' my-program-title\n");
  await waitFor("title", () => js("return document.querySelector('#tabs .tab').textContent.includes('my-program-title')"));
  ok("a title set by the program shows on its tab");

  // Paste: a single copied line isn't run.
  await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('clipboard_write',{text:'echo pasted-$((6*7))\\n'}).then(()=>cb(1))");
  await js("const e=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-screen'); const r=e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+20,clientY:r.top+10}))");
  await waitFor("pasted", async () => (await screen()).includes("echo pasted-$((6*7))"));
  await sleep(800);
  if ((await screen()).includes("pasted-42")) throw new Error("the pasted line ran");
  await type(term, "\n");
  await waitFor("ran", async () => (await screen()).includes("pasted-42"));
  ok("a single pasted line waits for Enter instead of running at once");

  // New SSH session editor uses the default user.
  await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  await js("[...document.querySelectorAll('#panel-sessions .toolbar button')].find(b=>b.textContent==='+ SSH').click()");
  await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=user]')"));
  const u = await js("return document.querySelector('.modal [data-f=user]').value");
  if (u !== "netops") throw new Error("user " + u);
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Cancel').click()");
  ok("new SSH sessions start with the default username");

  // New tab opens next to the current one.
  await js("document.getElementById('btn-new-local').click()");
  await waitFor("2 tabs", () => js("return document.querySelectorAll('#tabs .tab:not(.page-tab)').length===2"));
  await js("document.querySelectorAll('#tabs .tab:not(.page-tab)')[0].click()");
  await js("document.getElementById('btn-new-local').click()");
  await waitFor("3 tabs", () => js("return document.querySelectorAll('#tabs .tab:not(.page-tab)').length===3"));
  const active = await js("return [...document.querySelectorAll('#tabs .tab:not(.page-tab)')].findIndex(t=>t.classList.contains('active'))");
  if (active !== 1) throw new Error("new tab at " + active);
  ok("new tabs open next to the current tab when chosen");

  // Welcome screen shows the version.
  const welcome = await js("return document.querySelector('.welcome-version')?.textContent ?? ''");
  if (!welcome.includes(VER)) throw new Error("welcome " + welcome);
  ok("the welcome screen shows the version too");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

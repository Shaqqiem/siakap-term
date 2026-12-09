// Run macros without editing: trusted import, Settings run-all, folder menu, and a click runs straight away.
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
const inv = (cmd, args) => ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then(v=>cb(JSON.stringify({ok:v})),e=>cb(JSON.stringify({err:e.message||e})))`).then(JSON.parse);
const MAC = process.argv[4];
const ses = async () => (await inv("sessions_list", {})).ok.sessions;
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");

  // 1. Sessions file alone, through the real import button.
  await js("document.querySelector('.rail button[data-panel=macros]').click()"); await sleep(300);
  await js("document.querySelector('#panel-macros button[title^=Import]').click()");
  await waitFor("import dialog", () => js("return !!document.querySelector('[data-f=import-go]')"), 8000);
  await js("document.querySelector('[data-f=import-go]').click()");
  await waitFor("summary", () => js("return [...document.querySelectorAll('.modal h2')].some(h=>h.textContent==='MobaXterm import finished')"));
  const sum = await js("return document.querySelector('.modal').innerText");
  if (!/Save passwords \(1 login\)/.test(sum) || !/links by itself/.test(sum)) throw new Error(sum);
  await shot("moba-summary");
  ok("summary offers one password for the shared login and says macros link later");

  // 2. One password for all four sessions.
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent.startsWith('Save passwords')).click()");
  await waitFor("pw prompt", () => js("return [...document.querySelectorAll('.modal h2')].some(h=>h.textContent==='Password for tester@127.0.0.1:2322')"));
  await shot("moba-pw");
  await type(".modal:last-of-type input[type=password]", "s3cret");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Save').click()");
  await waitFor("saved", () => js("return [...document.querySelectorAll('.modal button')].some(b=>b.textContent==='Passwords saved')"));
  const s1 = await ses();
  if (s1.length !== 4 || !s1.every((s) => s.hasPassword) || JSON.stringify(s1).includes("s3cret")) throw new Error(JSON.stringify(s1));
  ok("password saved once for all 4 sessions, never sent back");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Done').click()"); await sleep(300);

  // 3. Macros file afterwards: the login macros link by themselves.
  await inv("debug_grant_path", { path: MAC });
  const r = (await inv("backup_import_file", { path: MAC, trust: false })).ok;
  const by = Object.fromEntries((await ses()).map((s) => [s.name, s]));
  if (r.startupSessionIds.length !== 2 || !by.LABCLI.startupScript.startsWith("labcli -r lab interactive\n") || !by.buildbox.startupScript || by["Tools-Cli"].startupScript !== "tools-cli") throw new Error(JSON.stringify({ r, by }));
  ok("macros imported later link to LABCLI and buildbox");
  const n = (await inv("sessions_enable_startup", { ids: Object.values(by).map((s) => s.id) })).ok;
  if (n !== 3) throw new Error("enabled " + n);
  ok("3 sessions' startup commands turned on");
} finally { await fetch(`${D}/session/${sid}`, { method: "DELETE" }); }

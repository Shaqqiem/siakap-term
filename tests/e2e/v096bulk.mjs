// Delete all / delete folder with contents (macros, sessions); duplicate-copy rename quirk fixed.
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
const mac = (name, folder, script) => inv("macro_save", { m: { id: "", name, folder, script, editBeforeRun: false, parameterDefaults: {} } });
const ses = (name, folder) => inv("session_save", { input: { session: { id: "", name, folder, kind: "ssh", host: "127.0.0.1", port: 2222, user: "siakaptest", auth: "auto", keyPath: "", shell: "", postConnectMacro: null, serial: { port: "", baud: 9600, dataBits: 8, parity: "none", stopBits: 1, flow: "none" }, startupScript: "", startupEnabled: false, startupDir: "" }, password: "pw-secret", clearPassword: false } });
const counts = async () => { const m = await inv("macros_list", {}); const s = await inv("sessions_list", {}); return { macros: m.ok.length, sessions: s.ok.sessions.length, sfolders: s.ok.folders, mfolders: s.ok.macroFolders, list: m.ok }; };
const modalHas = (re) => js(`return ${re}.test(document.querySelector('.modal')?.innerText||'')`);
const reload = async () => { await js("location.reload()"); await sleep(2500); if (await js("return !document.getElementById('lock').classList.contains('hidden')")) { await type("#lock-pass", "correct horse battery"); await js("document.getElementById('lock-submit').click()"); } await waitFor("app2", () => js("return !document.getElementById('app').classList.contains('hidden')")); await sleep(1200); await js("document.querySelector('.splash')?.click(); document.querySelector('.tour-skip')?.click()"); };
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");

  // 1. Duplicate quirk: copy a macro, rename the copy -> allowed; a brand-new identical one -> refused.
  const id = (await mac("Show port", "NCP", "show int {{port}}")).ok;
  const copyId = (await inv("macro_duplicate", { id })).ok;
  const list = (await counts()).list;
  const copy = list.find((m) => m.id === copyId);
  const renamed = await inv("macro_save", { m: { ...copy, name: "Show port (uplinks)" } });
  if (renamed.err) throw new Error("rename of a copy refused: " + renamed.err);
  const dup = await mac("Another", "NCP", "SHOW  INT {{x}}");
  if (!/already does the same thing/.test(dup.err || "")) throw new Error("new duplicate not refused: " + JSON.stringify(dup));
  ok(`a duplicated macro can be renamed; a new identical one is still refused ("${dup.err}")`);

  // 2. Delete a macro folder with its contents from the right-click menu.
  await mac("Uplink", "NCP/NV", "show ver"); await mac("Lab one", "Lab", "uptime"); await mac("Top", "", "date");
  await reload();
  await js("document.querySelector('.rail button[data-panel=macros]').click()"); await sleep(500);
  await js("const r=[...document.querySelectorAll('#panel-macros .folder-row')].find(r=>r.querySelector('.name')?.textContent==='NCP'); r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:200,clientY:200}))");
  await waitFor("menu", () => js("return [...document.querySelectorAll('.menu-item')].some(b=>b.textContent==='Delete folder and its macros...')"));
  await js("[...document.querySelectorAll('.menu-item')].find(b=>b.textContent==='Delete folder and its macros...').click()");
  await waitFor("confirm", () => modalHas("/Delete folder NCP\\?/"));
  if (!(await modalHas("/3 macros inside/"))) throw new Error("count: " + (await js("return document.querySelector('.modal').innerText")));
  if (!(await js("return document.querySelector('[data-f=bulk-delete]').disabled"))) throw new Error("delete enabled before typing");
  await type("[data-f=bulk-count]", "2"); await sleep(200);
  if (!(await js("return document.querySelector('[data-f=bulk-delete]').disabled"))) throw new Error("wrong number accepted");
  await js("const i=document.querySelector('[data-f=bulk-count]'); i.value=''; i.dispatchEvent(new Event('input'))");
  await type("[data-f=bulk-count]", "3"); await sleep(300); await shot("bulk-folder");
  await js("document.querySelector('[data-f=bulk-delete]').click()");
  await waitFor("deleted", () => counts().then((c) => c.macros === 2));
  const c1 = await counts();
  if (c1.list.some((m) => m.folder.startsWith("NCP"))) throw new Error("NCP macros left");
  ok("right-click a macro folder > Delete folder and its macros: asks for the number (3), deletes NCP and NCP/NV, keeps Lab and top level");

  // 3. Settings > Macros > Delete all macros.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("btn", () => js("return !!document.querySelector('[data-f=delete-all-macros]')"));
  await js("document.querySelector('[data-f=delete-all-macros]').scrollIntoView({block:'center'})"); await sleep(300); await shot("bulk-settings-macros");
  await js("document.querySelector('[data-f=delete-all-macros]').click()");
  await waitFor("confirm2", () => modalHas("/Delete all macros\\?/"));
  if (!(await js("return !!document.querySelector('[data-f=bulk-export]')"))) throw new Error("no export button");
  await type("[data-f=bulk-count]", "2"); await sleep(200);
  await js("document.querySelector('[data-f=bulk-delete]').click()");
  await waitFor("all gone", () => counts().then((c) => c.macros === 0 && c.mfolders.length === 0));
  ok("Settings > Macros > Delete all macros (with Export a backup first, type 2) removes every macro and macro folder");

  // 4. Sessions: Settings > Sessions > Delete all sessions.
  await ses("web", "Prod/Web"); await ses("db", "Prod"); await ses("lab", "Lab");
  await reload();
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("sessions section", () => js("return !!document.querySelector('#set-sessions [data-f=delete-all-sessions]')"));
  const sec = await js("return document.querySelector('#set-sessions').innerText");
  if (!/3 saved/.test(sec)) throw new Error(sec);
  await js("document.querySelector('#set-sessions').scrollIntoView()"); await sleep(300); await shot("bulk-settings-sessions");
  await js("document.querySelector('[data-f=delete-all-sessions]').click()");
  await waitFor("confirm3", () => modalHas("/Delete all sessions\\?[\\s\\S]*saved passwords go too/"));
  await type("[data-f=bulk-count]", "3"); await sleep(200);
  await js("document.querySelector('[data-f=bulk-delete]').click()");
  await waitFor("sessions gone", () => counts().then((c) => c.sessions === 0 && c.sfolders.length === 0));
  ok("Settings > Sessions shows the count and Delete all sessions removes them (and their folders and saved passwords)");
  // Cancel deletes nothing.
  await ses("keep", "Keep");
  await js("[...document.querySelectorAll('.tab')].find(t=>/bash/.test(t.innerText)).click()"); await sleep(300);
  await reload();
  await js("document.querySelector('.rail button[data-panel=sessions]').click()"); await sleep(500);
  await js("const r=[...document.querySelectorAll('#panel-sessions .folder-row, #panel-sessions .row')].find(r=>r.querySelector('.name')?.textContent==='Keep'); r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:200,clientY:200}))");
  await waitFor("smenu", () => js("return [...document.querySelectorAll('.menu-item')].some(b=>b.textContent==='Delete folder and its sessions...')"));
  await js("[...document.querySelectorAll('.menu-item')].find(b=>b.textContent==='Delete folder and its sessions...').click()");
  await waitFor("confirm4", () => modalHas("/Delete folder Keep\\?/"));
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Cancel').click()"); await sleep(400);
  if ((await counts()).sessions !== 1) throw new Error("cancel deleted something");
  ok("session folders have Delete folder and its sessions too; Cancel deletes nothing");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

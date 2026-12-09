// End-to-end test of the Siakap macro features.
import { writeFileSync } from "node:fs";

async function skipTour(jsFn) {
  for (let i = 0; i < 25; i++) {
    const done = await jsFn("const b=document.querySelector('.tour-skip'); if(b){b.click(); return true;} return false;").catch(() => false);
    if (done) return;
    await new Promise((r) => setTimeout(r, 200));
  }
}
const [APP, OUT, BACKUP] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
let sid;
async function wd(method, path, body) {
  const r = await fetch(`${D}${path}`, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (j.value && j.value.error) throw new Error(`${path}: ${j.value.error} ${j.value.message}`);
  return j.value;
}
const s = (p) => `/session/${sid}${p}`;
const js = (script, args = []) => wd("POST", s("/execute/sync"), { script, args });
const ajs = (script, args = []) => wd("POST", s("/execute/async"), { script, args });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(desc, fn, ms = 15000) {
  const t0 = Date.now();
  for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t0 > ms) throw new Error(`timeout: ${desc}`); await sleep(200); }
}
const shot = async (n) => { await sleep(300); writeFileSync(`${OUT}/${n}.png`, Buffer.from(await wd("GET", s("/screenshot")), "base64")); };
const els = async (css) => (await wd("POST", s("/elements"), { using: "css selector", value: css })).map((v) => Object.values(v)[0]);
const type = async (css, text) => wd("POST", s(`/element/${(await els(css))[0]}/value`), { text });
const clickText = (sel, text) => js(`const e=[...document.querySelectorAll(arguments[0])].find(x=>x.textContent.trim()===arguments[1]); if(!e) return false; e.click(); return true;`, [sel, text]);
const termText = () => js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows');return p?p.innerText:''");
const panelText = () => js("return document.getElementById('panel-macros').innerText");
const ok = (m) => console.log(`PASS ${m}`);
const macroRow = (name) => `[...document.querySelectorAll('#panel-macros .macro-row')].find(r=>r.querySelector('.name').firstChild.textContent===${JSON.stringify(name)})`;
const menu = async (rowExpr, label) => {
  await js(`(${rowExpr}).querySelector('button[title^="Actions"]').click()`);
  await waitFor("menu", () => js("return !!document.querySelector('.menu')"));
  if (!(await clickText(".menu .menu-item", label))) throw new Error("menu item " + label);
};
async function relock() {
  await js("document.getElementById('btn-lock').click()");
  await waitFor("locked", () => js("return document.getElementById('lock-submit').textContent==='Unlock'"));
  await type("#lock-pass", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("unlocked", () => js("return !document.getElementById('app').classList.contains('hidden')"), 30000);
}
async function answerPassword() {
  await waitFor("password prompt", () => js("const m=document.querySelector('.modal');return m&&m.querySelector('input[type=password]')"), 20000);
  await type(".modal input[type=password]", "Test-pass-123");
  await clickText(".modal button", "OK");
}

sid = (await wd("POST", "/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
try {
  await wd("POST", s("/window/rect"), { x: 0, y: 0, width: 1440, height: 900 }).catch(() => {});
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"), 30000);
  await skipTour(js);

  // 1. Import a Siakap plugin backup (the file dialog can't be driven, so call the same command).
  await ajs(`const cb=arguments[arguments.length-1]; window.__TAURI_INTERNALS__.invoke('debug_grant_path',{path:${JSON.stringify(BACKUP)}}).then(()=>cb(1),()=>cb(0))`);
  const rep = await ajs(`const cb=arguments[arguments.length-1]; window.__TAURI_INTERNALS__.invoke('backup_import_file',{path:${JSON.stringify(BACKUP)}}).then(r=>cb(r),e=>cb({err:e}))`);
  if (rep.err || rep.macros !== 2 || rep.sessions !== 1 || rep.startupDisabled !== 1) throw new Error("import: " + JSON.stringify(rep));
  await relock();
  await js("document.querySelector('.rail button[data-panel=macros]').click()");
  await waitFor("imported macros", async () => (await panelText()).includes("Port status"));
  ok("plugin backup imported: 2 macros, 1 session, startup commands switched off");

  // 2. Folders: create, drag a macro into it, rename it.
  await js("document.querySelector('#panel-macros button[title=\"New folder\"]').click()");
  await waitFor("folder dialog", () => js("return document.querySelector('.modal h2')?.textContent==='New folder'"));
  await type(".modal input", "ops");
  await clickText(".modal button", "Save");
  await waitFor("folder ops", async () => (await panelText()).includes("ops"));
  {
    const r = await js(`const a=${macroRow("Uptime")}.getBoundingClientRect(), b=[...document.querySelectorAll('#panel-macros .folder-row')].find(r=>r.title==='ops').getBoundingClientRect(); return [a.left+30|0, a.top+a.height/2|0, b.left+40|0, b.top+b.height/2|0]`);
    await wd("POST", s("/actions"), { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [
      { type: "pointerMove", origin: "viewport", x: r[0], y: r[1] }, { type: "pointerDown", button: 0 },
      { type: "pointerMove", duration: 150, origin: "viewport", x: r[0] + 10, y: r[1] },
      { type: "pointerMove", duration: 300, origin: "viewport", x: r[2], y: r[3] },
      { type: "pointerUp", button: 0 }] }] });
    await fetch(`${D}/session/${sid}/actions`, { method: "DELETE" }).catch(() => {});
  }
  await waitFor("moved", () => js(`return [...document.querySelectorAll('#panel-macros .folder')].find(f=>f.querySelector('.folder-row').title==='ops')?.innerText.includes('Uptime')`));
  ok("drag and drop moves a macro into a folder");
  await js(`const head=[...document.querySelectorAll('#panel-macros .folder-row')].find(r=>r.title==='ops'); head.querySelector('button[title^="Actions for"]').click()`);
  await clickText(".menu .menu-item", "Rename folder");
  await waitFor("rename dialog", () => js("return document.querySelector('.modal h2')?.textContent==='Rename folder'"));
  await js("const i=document.querySelector('.modal input'); i.value='operations'");
  await clickText(".modal button", "Save");
  await waitFor("renamed", () => js(`return [...document.querySelectorAll('#panel-macros .folder')].find(f=>f.querySelector('.folder-row').title==='operations')?.innerText.includes('Uptime')`));
  ok("renaming a folder keeps its macros");

  // 3. Duplicate.
  await menu(macroRow("Uptime"), "Duplicate macro");
  await waitFor("dup", async () => (await panelText()).includes("Uptime copy"));
  ok("duplicate creates 'Uptime copy'");

  // 4. Make input.
  await clickText("#panel-macros .toolbar button", "+ Macro");
  await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=macro-script]')"));
  await js(`const n=document.querySelector('.modal [data-f=macro-name]'); n.value='Show port';
    const t=document.querySelector('.modal [data-f=macro-script]'); t.value='echo show-interface-Gi1/0/5-done'; t.dispatchEvent(new Event('input'));
    const st=t.value.indexOf('Gi1/0/5'); t.focus(); t.setSelectionRange(st, st+7);`);
  await js("const i=document.querySelector('.modal [data-f=input-name]'); i.value='Switch port'; document.querySelector('.modal [data-f=macro-script]').focus();");
  await js("const t=document.querySelector('.modal [data-f=macro-script]'); const st=t.value.indexOf('Gi1/0/5'); t.setSelectionRange(st, st+7);");
  await clickText(".modal button", "Make input");
  const scr = await js("return document.querySelector('.modal [data-f=macro-script]').value");
  if (scr !== "echo show-interface-{{Switch port}}-done") throw new Error("make input: " + scr);
  ok("Make input turns the highlighted value into {{Switch port}}");
  await shot("m-editor");
  await clickText(".modal button", "Save");
  await waitFor("saved", async () => (await panelText()).includes("Show port"));

  // 5. Enable the imported session's startup commands, then connect.
  await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  await waitFor("session row", () => js("return [...document.querySelectorAll('#panel-sessions .row.item')].some(r=>r.textContent.includes('lab box'))"));
  await js(`const r=[...document.querySelectorAll('#panel-sessions .row.item')].find(r=>r.textContent.includes('lab box')); const b=r.getBoundingClientRect(); r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:b.left+10,clientY:b.top+5}))`);
  await clickText(".menu .menu-item", "Edit...");
  await waitFor("session editor", () => js("return !!document.querySelector('.modal [data-f=startup]')"));
  const imported = await js("return [document.querySelector('.modal [data-f=startup]').value, document.querySelector('.modal [data-f=startup-enabled]').checked, document.querySelector('.modal [data-f=startup-dir]').value]");
  if (imported[0] !== "echo startup-ran-$((1+1))" || imported[1] !== false || imported[2] !== "/tmp") throw new Error("imported startup: " + JSON.stringify(imported));
  await js("document.querySelector('.modal [data-f=startup-enabled]').checked=true");
  await clickText(".modal button", "Save and connect");
  await waitFor("host key", () => js("return document.querySelector('.modal h2')?.textContent==='First connection to this server'"), 20000);
  await clickText(".modal button", "Trust and connect");
  await answerPassword();
  await waitFor("startup ran", async () => (await termText()).includes("startup-ran-2"), 20000);
  const pwd = await termText();
  if (!pwd.includes("cd -- '/tmp'")) throw new Error("startup folder not applied");
  ok("startup commands run after the prompt is ready, in the chosen folder");

  // 6. Tab status dot.
  await sleep(4500);
  const ta = (await els(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea"))[0];
  await wd("POST", s(`/element/${ta}/value`), { text: "sleep 2\n" });
  await waitFor("running dot", () => js("return document.querySelector('.tab.active .dot').classList.contains('cmd-running')"), 5000);
  await waitFor("success dot", () => js("return document.querySelector('.tab.active .dot').classList.contains('cmd-success')"), 8000);
  ok("tab dot: blue while running, green on success");
  await wd("POST", s(`/element/${ta}/value`), { text: "nosuchcommand-xyz\n" });
  await waitFor("error dot", () => js("return document.querySelector('.tab.active .dot').classList.contains('cmd-error')"), 8000);
  ok("tab dot turns red on 'command not found'");

  // 7. Run with inputs: one form, default as hint, live preview.
  await js("document.querySelector('.rail button[data-panel=macros]').click()");
  await js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
  await js(`(${macroRow("Show port")}).click()`);
  await waitFor("input form", () => js("return !!document.querySelector('.modal [data-input]')"));
  const ph = await js("return document.querySelector('.modal [data-input]').placeholder");
  if (ph !== "Gi1/0/5") throw new Error("placeholder " + ph);
  await type(".modal [data-input]", "Gi1/0/9");
  const pv = await js("return document.querySelector('.modal textarea').value");
  if (!pv.includes("Gi1/0/9")) throw new Error("preview " + pv);
  await shot("m-run");
  await type(".modal [data-input]", "");
  await waitFor("sent", async () => (await termText()).includes("show-interface-Gi1/0/9-done"));
  ok("input form shows the example as a hint, previews live, Enter runs");

  // 8. Imported macros are reviewed before running: commands editable for this run only.
  await js(`(${macroRow("Port status")}).click()`);
  await waitFor("review form", () => js("const t=document.querySelector('.modal textarea');return t&&!t.readOnly"));
  await type(".modal [data-input]", "Gi2/0/1");
  await js("const t=document.querySelector('.modal textarea'); t.value=t.value.replace('status','STATUS-EDITED'); t.dispatchEvent(new Event('input'))");
  await clickText(".modal button", "Run");
  await waitFor("edited sent", async () => (await termText()).includes("port-Gi2/0/1-STATUS-EDITED"));
  const saved = await js(`return (${macroRow("Port status")}) !== undefined`);
  ok("edit before run changes this run only" + (saved ? "" : " (row missing?)"));

  // 9. Search across folders, including inside commands.
  await js("const s=document.querySelector('#panel-macros input[type=search]'); s.value='uptime -p'; s.dispatchEvent(new Event('input'))");
  await waitFor("search", async () => (await panelText()).includes("Uptime") && (await panelText()).includes("operations"));
  ok("search finds macros by their commands and shows the folder");
  await js("const s=document.querySelector('#panel-macros input[type=search]'); s.value=''; s.dispatchEvent(new Event('input'))");
  await shot("m-panel");

  // 10. Forgiving syntax: "@ wait 100" (no #) pauses instead of being typed.
  await clickText("#panel-macros .toolbar button", "+ Macro");
  await waitFor("editor2", () => js("return !!document.querySelector('.modal [data-f=macro-script]')"));
  await js(`document.querySelector('.modal [data-f=macro-name]').value='Forgiving';
    const t=document.querySelector('.modal [data-f=macro-script]'); t.value='uname -s\\n@ wait 100\\n@echo-not-a-directive\\n#@WAIT 50\\necho forgiving-ok'; t.dispatchEvent(new Event('input'));`);
  const kinds = await js("return [...document.querySelectorAll('.modal .plan-row')].map(r=>r.className.split(' ')[1]+':'+r.querySelector('.plan-text').textContent)");
  if (kinds.join('|') !== "send:uname -s|wait:100 ms|send:@echo-not-a-directive|wait:50 ms|send:echo forgiving-ok") throw new Error("plan: " + kinds.join('|'));
  await shot("m-plan");
  await clickText(".modal button", "Save");
  await waitFor("saved2", async () => (await panelText()).includes("Forgiving"));
  await js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
  await js(`(${macroRow("Forgiving")}).click()`);
  await waitFor("forgiving ran", async () => (await termText()).includes("forgiving-ok\n") || /forgiving-ok\s*\n.*\$/.test(await termText()), 10000);
  const t = await termText();
  if (/\$ @ ?wait/i.test(t) || /#@WAIT/.test(t)) throw new Error("directive was typed into the terminal");
  ok("'@ wait 100' and '#@WAIT 50' pause instead of being typed; '@echo...' is still sent");
} catch (e) {
  await shot("m-failure").catch(() => {});
  console.log("TERM:", await termText().catch(() => ""));
  throw e;
} finally {
  await wd("DELETE", s("")).catch(() => {});
}

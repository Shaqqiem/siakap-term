// Save terminal output, log a terminal to a file, automatic session logs.
// Run with SIAKAP_TEST_SAVE_DIR=$DIR/save and SIAKAP_TEST_LOG_DIR=$DIR/auto (debug builds skip the dialogs).
import fs from "node:fs";
const [APP, DIR] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const term = ".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea";
const screen = () => js("return document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows').innerText");
const menu = async (label) => {
  await js("const e=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-screen'); const r=e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,shiftKey:true,clientX:r.left+20,clientY:r.top+10}))");
  await js(`[...document.querySelectorAll('.menu .menu-item')].find(b=>b.textContent===${JSON.stringify(label)}).click()`);
};
const files = (sub, ext) => fs.readdirSync(`${DIR}/${sub}`).filter((f) => f.endsWith(ext));
const read = (sub, f) => fs.readFileSync(`${DIR}/${sub}/${f}`, "utf8");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("document.querySelector('.tour-skip')?.click()");
  await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
  await waitFor("prompt", async () => (await screen()).includes("$"));
  await type(term, "printf '\\033[31mred-%s\\033[0m\\n' save-123\n");
  await waitFor("echo", async () => (await screen()).includes("red-save-123"));

  // 1. Save output.
  await menu("Save output to file...");
  const txt = await waitFor("saved", async () => files("save", ".txt").find((f) => read("save", f).includes("red-save-123")));
  if (read("save", txt).includes("\x1b")) throw new Error("escape codes in saved output");
  ok(`Save output to file writes the terminal text without colour codes (${txt})`);

  // 2. Log to file, then stop.
  await menu("Log to file...");
  await waitFor("rec", () => js("return !!document.querySelector('.tab-content:not(.hidden) .pane.focused .pane-rec') && !!document.querySelector('#tabs .tab.active .tab-rec')"));
  const log = await waitFor("log file", async () => files("save", ".log")[0]);
  await type(term, "printf '\\033[32m%s\\033[0m\\n' logged-456\n");
  await waitFor("logged", async () => read("save", log).includes("logged-456"));
  const manual = read("save", log);
  if (manual.includes("\x1b") || !manual.startsWith("# Siakap Terminal session log")) throw new Error(JSON.stringify(manual.slice(0, 200)));
  ok("Log to file records what the terminal prints as plain text, with a REC badge on the pane and tab");
  await menu("Stop logging to file");
  await waitFor("rec gone", () => js("return !document.querySelector('.pane-rec') && !document.querySelector('.tab-rec')"));
  await type(term, "echo after-stop-789\n");
  await waitFor("echo2", async () => (await screen()).includes("after-stop-789"));
  await sleep(500);
  if (read("save", log).includes("after-stop-789")) throw new Error("logged after stop");
  ok("Stop logging stops writing to the file");

  // 3. Automatic logs: choose the folder and tick the box in Settings.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return !!document.querySelector('#panel-settings .log-dir-row button')"));
  await js("document.querySelector('#panel-settings .log-dir-row button').click()");
  await waitFor("folder chosen", () => js("return document.querySelector('#panel-settings .log-dir').textContent.endsWith('/auto')"));
  await waitFor("toggle enabled", () => js("return ![...document.querySelectorAll('#panel-settings label.check')].find(l=>l.textContent.includes('Log every terminal')).querySelector('input').disabled"));
  await js("[...document.querySelectorAll('#panel-settings label.check')].find(l=>l.textContent.includes('Log every terminal')).querySelector('input').click()");
  await sleep(800);
  const dirAfter = await ajs("const cb=arguments[0]; const I=window.__TAURI_INTERNALS__; (async()=>{ const s=await I.invoke('settings_get'); s.logDir='/etc'; await I.invoke('settings_save',{settings:s}); const s2=await I.invoke('settings_get'); cb(s2.logAuto + ' ' + s2.logDir); })().catch(e=>cb('ERR '+JSON.stringify(e)))");
  if (!dirAfter.startsWith("true ") || !dirAfter.endsWith("/auto")) throw new Error("settings after save: " + dirAfter);
  ok("the log folder is set by the folder button and can't be changed by saving settings");
  await js("document.querySelector('#tabs .page-tab .tab-close').click()");
  await js("document.getElementById('btn-new-local').click()");
  const f = await waitFor("auto file", async () => files("auto", ".log")[0], 15000);
  if (!/^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d_.+\.log$/.test(f)) throw new Error("name " + f);
  await waitFor("auto rec", () => js("return !!document.querySelector('.tab-content:not(.hidden) .pane.focused .pane-rec')"));
  await sleep(800);
  await type(term, "echo auto-logged-000\n");
  await waitFor("auto content", async () => read("auto", f).includes("auto-logged-000"));
  ok(`automatic logging starts a log for each new terminal in the chosen folder (${f})`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

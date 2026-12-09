// 0.11.1: Ctrl+C / Ctrl+V in the terminal, macro warnings.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script, args = []) => post(`/session/${sid}/execute/sync`, { script, args });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const el = async (css) => Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0];
const type = async (css, text) => post(`/session/${sid}/element/${await el(css)}/value`, { text });
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await get(`/session/${sid}/screenshot`), "base64"));
const waitFor = async (d, fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(150); } };
const ok = (m) => console.log("PASS " + m);
const CTRL = "\uE009", SHIFT = "\uE008", ENTER = "\uE007", ESC = "\uE00C", DOWN = "\uE015";
const keys = (ks) => post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: ks.flatMap((k) => [{ type: "keyDown", value: k }]).concat([...ks].reverse().map((k) => ({ type: "keyUp", value: k }))) }] });
const termText = () => js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows');return p?p.innerText:''");
const clickText = (sel, text) => js(`const e=[...document.querySelectorAll(arguments[0])].find(x=>x.textContent.trim()===arguments[1]); if(!e) return false; e.click(); return true;`, [sel, text]);
const macroRow = (name) => `[...document.querySelectorAll('#panel-macros .macro-row')].find(r=>r.querySelector('.name').firstChild.textContent===${JSON.stringify(name)})`;
const focusTerm = () => js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
const clip = async () => JSON.parse(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('clipboard_read').then(t=>cb(JSON.stringify(t)), e=>cb(JSON.stringify('ERR '+e)))"));
const FP = process.argv[4];
const paneTexts = () => js("return [...document.querySelectorAll('.tab-content:not(.hidden) .pane .xterm-rows')].map(p=>p.innerText)");
const palette = async (q) => {
  await js("document.getElementById('btn-palette').click()");
  await waitFor("palette", () => js("return !!document.querySelector('.modal .palette-results')"));
  await type(".modal input", q);
  await sleep(150);
  return js("return [...document.querySelectorAll('.modal .palette-result')].map(b=>b.querySelector('.pl-label').textContent)");
};
const SAVE = process.env.E2E_WORK + "/logtest/save";
const PLUGIN = new URL("./fixtures/plugin-backup.json", import.meta.url).pathname;
const inv = (cmd, args) => ajs(`const cb=arguments[arguments.length-1]; window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)},${JSON.stringify(args)}).then(r=>cb({r}),e=>cb({err:String(e?.message??JSON.stringify(e))}))`);
const importFile = async (p) => { await inv("debug_grant_path", { path: p }); return inv("backup_import_file", { path: p }); };
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"), 30000);
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");

  const r0 = await importFile(PLUGIN);
  if (r0.err || r0.r.macros !== 2) throw new Error("plain plugin import: " + JSON.stringify(r0));
  ok("plain backup (Tabby plugin) still imports");

  // Export through the Macros panel menu: scrambled by default.
  await js("document.querySelector('.rail button[data-panel=macros]').getAttribute('aria-pressed')!=='true' && document.querySelector('.rail button[data-panel=macros]').click()");
  const menu = async (label) => {
    await js("[...document.querySelectorAll('#panel-macros button')].find(b=>/export/i.test(b.title||b.getAttribute('aria-label')||''))?.click()");
    await waitFor("menu", () => js("return !!document.querySelector('.menu')"));
    if (!(await clickText(".menu button, .menu [role=menuitem]", label))) throw new Error("no menu item " + label + ": " + await js("return document.querySelector('.menu')?.innerText"));
  };
  await menu("Export sessions and macros");
  const scr = SAVE + "/siakap-backup.json";
  await waitFor("scrambled file", async () => fs.existsSync(scr));
  const txt = fs.readFileSync(scr, "utf8");
  if (!txt.includes('"siakap-scrambled"') || txt.includes("Port status") || txt.includes("tabby-personal-sidebar")) throw new Error("not scrambled: " + txt.slice(0, 200));
  const toastText = await js("return document.getElementById('toasts').innerText");
  if (!toastText.includes("Only Siakap can open it")) throw new Error("toast: " + toastText);
  ok("export is scrambled by default, toast explains it");

  // Plain export asks first and lists what is readable.
  await menu("Export plain file (not scrambled)...");
  await waitFor("warning", () => js("return document.querySelector('.modal h2')?.textContent==='Export a plain file?'"));
  const warn = await js("return document.querySelector('.modal').innerText");
  if (!warn.includes("private key file paths") || !warn.includes("never included")) throw new Error("warning: " + warn);
  await clickText(".modal button", "Export plain file");
  const pl = SAVE + "/siakap-backup-plain.json";
  await waitFor("plain file", async () => fs.existsSync(pl));
  if (!fs.readFileSync(pl, "utf8").includes("Port status")) throw new Error("plain file not readable");
  ok("plain export warns first and writes readable JSON");

  // Tampered scrambled file is refused; intact one imports (duplicates skipped).
  const j = JSON.parse(txt); j.data = (j.data[0] === "A" ? "B" : "A") + j.data.slice(1);
  const bad = SAVE + "/tampered.json"; fs.writeFileSync(bad, JSON.stringify(j));
  const r1 = await importFile(bad);
  if (!r1.err || !/damaged or was changed/.test(r1.err)) throw new Error("tamper: " + JSON.stringify(r1));
  const r2 = await importFile(scr);
  if (r2.err || r2.r.duplicates !== 2) throw new Error("scrambled import: " + JSON.stringify(r2));
  ok("tampered file refused; scrambled file imports (2 duplicates skipped)");
} catch (e) { await shot("fail").catch(() => {}); throw e; } finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

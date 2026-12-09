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
const CTRL = "";
const keys = (ks) => post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: ks.flatMap((k) => [{ type: "keyDown", value: k }]).concat([...ks].reverse().map((k) => ({ type: "keyUp", value: k }))) }] });
const termText = () => js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows');return p?p.innerText:''");
const clickText = (sel, text) => js(`const e=[...document.querySelectorAll(arguments[0])].find(x=>x.textContent.trim()===arguments[1]); if(!e) return false; e.click(); return true;`, [sel, text]);
const macroRow = (name) => `[...document.querySelectorAll('#panel-macros .macro-row')].find(r=>r.querySelector('.name').firstChild.textContent===${JSON.stringify(name)})`;
const focusTerm = () => js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
const clip = async () => JSON.parse(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('clipboard_read').then(t=>cb(JSON.stringify(t)), e=>cb(JSON.stringify('ERR '+e)))"));
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("prompt", async () => /\$\s*$/m.test(await termText()), 15000);
  await focusTerm();

  // Ctrl+C with text selected copies (then clears the selection).
  await keys(["e", "c", "h", "o", " ", "c", "o", "p", "y", "m", "e", ""]);
  await waitFor("echo", async () => (await termText()).split("\n").some((l) => l.trim() === "copyme"));
  const scr = await el(".tab-content:not(.hidden) .pane.focused .xterm-screen");
  const row = await js("const rows=[...document.querySelectorAll('.tab-content:not(.hidden) .pane.focused .xterm-rows > div')]; const i=rows.findIndex(r=>r.textContent.trim()==='copyme'); const r=rows[i].getBoundingClientRect(), s=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-screen').getBoundingClientRect(); return [Math.round(r.left - s.left - s.width/2 + 12), Math.round(r.top - s.top - s.height/2 + r.height/2)]");
  await post(`/session/${sid}/actions`, { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", origin: { "element-6066-11e4-a52e-4f735466cecf": scr }, x: row[0], y: row[1] }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }] }] });
  await sleep(300);
  await focusTerm();
  await keys([CTRL, "c"]); await sleep(500);
  const c1 = await clip();
  if (c1 !== "copyme") throw new Error("clipboard: " + JSON.stringify(c1));
  ok("Ctrl+C with \"copyme\" selected copies it to the clipboard");
  // Ctrl+C with nothing selected still stops the program.
  await keys(["s", "l", "e", "e", "p", " ", "3", "0", ""]); await sleep(600);
  await keys([CTRL, "c"]);
  await waitFor("interrupted", async () => { const t = (await termText()).split("\n").filter((l) => l.trim()); return /\^C/.test(t.slice(-3).join("\n")) && /\$\s*$/.test(t[t.length - 1]); }, 5000);
  ok("Ctrl+C with nothing selected still stops the running program (sleep 30 is interrupted)");
  // Ctrl+V pastes.
  await keys([CTRL, "v"]); await sleep(600);
  const last = (await termText()).split("\n").filter((l) => l.trim()).pop();
  if (!/copyme\s*$/.test(last)) throw new Error("paste: " + last);
  await keys(["", "", "", "", "", ""]);
  ok("Ctrl+V pastes the clipboard at the prompt");

  // A macro with a caution warning.
  await js("document.querySelector('.rail button[data-panel=macros]').click()");
  const mk = async (name, script, warning, level) => {
    await clickText("#panel-macros .toolbar button", "+ Macro");
    await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=macro-warning]')"));
    await js(`document.querySelector('.modal [data-f=macro-name]').value=${JSON.stringify(name)}; const t=document.querySelector('.modal [data-f=macro-script]'); t.value=${JSON.stringify(script)}; t.dispatchEvent(new Event('input')); document.querySelector('.modal [data-f=macro-warning]').value=${JSON.stringify(warning)}; document.querySelector('.modal [data-f=macro-warning-level]').value=${JSON.stringify(level)};`);
    if (level === "danger") await shot("macro-warning-editor");
    await clickText(".modal button", "Save");
    await waitFor("saved", () => js(`return !!(${macroRow(name)})`));
  };
  await mk("Clear logs", "echo logs-cleared", "This command is destructive: it deletes the logs.", "caution");
  await mk("Reboot switch", "echo switch-rebooting", "Reboots the switch. Everyone on it loses their connection.", "danger");
  const badges = await js(`return [${macroRow("Clear logs")}.querySelector('.badge.warn')?.textContent, ${macroRow("Reboot switch")}.querySelector('.badge.warn')?.textContent]`);
  if (badges.join() !== "caution,danger") throw new Error("badges " + badges);
  ok("the editor saves a warning and its level; the list shows caution and danger badges");
  await focusTerm();
  await js(`(${macroRow("Clear logs")}).click()`);
  await waitFor("caution", () => js("return /This command is destructive: it deletes the logs/.test(document.querySelector('.macro-warning.caution')?.innerText||'')"));
  const into = await js("return document.querySelector('.modal').innerText");
  if (!/It will type into: /.test(into)) throw new Error(into);
  await shot("macro-warning-caution");
  await js("document.querySelector('[data-f=warn-cancel]').click()"); await sleep(600);
  if ((await termText()).includes("logs-cleared")) throw new Error("ran after Cancel");
  await focusTerm();
  await js(`(${macroRow("Clear logs")}).click()`);
  await waitFor("caution2", () => js("return !!document.querySelector('[data-f=warn-run]')"));
  await js("document.querySelector('[data-f=warn-run]').click()");
  await waitFor("ran", async () => (await termText()).includes("logs-cleared"));
  ok("caution: shows the warning and the target terminal; Cancel sends nothing, Run anyway runs it");
  // Danger: type the name.
  await focusTerm();
  await js(`(${macroRow("Reboot switch")}).click()`);
  await waitFor("danger", () => js("return !!document.querySelector('.macro-warning.danger') && document.querySelector('[data-f=warn-run]').textContent==='Run' && !document.querySelector('[data-f=warn-type]')"));
  await js("document.querySelector('[data-f=warn-run]').click(); document.querySelector('[data-f=warn-run]').click()");
  await sleep(300);
  if (!(await js("return !!document.querySelector('.macro-warning.danger') && document.querySelector('[data-f=warn-run]').textContent==='Click again to run'"))) throw new Error("a double-click ran it");
  if ((await termText()).includes("switch-rebooting")) throw new Error("sent on a double-click");
  await shot("macro-warning-danger");
  await sleep(300);
  await js("document.querySelector('[data-f=warn-run]').click()");
  await waitFor("ran2", async () => (await termText()).includes("switch-rebooting"));
  ok("danger: no typing; Run turns into Click again to run, a quick double-click does nothing, the second click runs it");
  // Kept in a backup.
  const exp = JSON.parse(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('macros_list').then(r=>cb(JSON.stringify(r)))"));
  const list = Array.isArray(exp) ? exp : exp.macros;
  const reb = list.find((m) => m.name === "Reboot switch");
  if (reb.warning !== "Reboots the switch. Everyone on it loses their connection." || reb.warningLevel !== "danger") throw new Error(JSON.stringify(reb));
  ok("the warning is stored with the macro");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

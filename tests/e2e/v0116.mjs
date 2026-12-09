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
const CTRL = "\uE009", SHIFT = "\uE008", ENTER = "\uE007", ESC = "\uE00C";
const keys = (ks) => post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: ks.flatMap((k) => [{ type: "keyDown", value: k }]).concat([...ks].reverse().map((k) => ({ type: "keyUp", value: k }))) }] });
const termText = () => js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows');return p?p.innerText:''");
const clickText = (sel, text) => js(`const e=[...document.querySelectorAll(arguments[0])].find(x=>x.textContent.trim()===arguments[1]); if(!e) return false; e.click(); return true;`, [sel, text]);
const macroRow = (name) => `[...document.querySelectorAll('#panel-macros .macro-row')].find(r=>r.querySelector('.name').firstChild.textContent===${JSON.stringify(name)})`;
const focusTerm = () => js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
const clip = async () => JSON.parse(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('clipboard_read').then(t=>cb(JSON.stringify(t)), e=>cb(JSON.stringify('ERR '+e)))"));
const rows = () => js("return [...document.querySelectorAll('.tab-content:not(.hidden) .pane.focused .xterm-rows > div')].map(r=>r.textContent.trim())");
const downBtn = () => js("const b=document.querySelector('.tab-content:not(.hidden) .pane.focused .scroll-down'); return b && {shown:!b.classList.contains('hidden'), isNew:b.classList.contains('new')}");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("prompt", async () => /\$\s*$/m.test(await termText()), 15000);
  await focusTerm();

  // 1. Multi-line paste: shown in an editable box; Enter pastes, Shift+Enter adds a line.
  await js(`const dt=new DataTransfer(); dt.setData('text/plain','echo pasted-one\\necho pasted-two'); document.querySelector('.tab-content:not(.hidden) .pane.focused').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));`);
  await waitFor("paste review", () => js("return !!document.querySelector('.modal [data-f=paste-text]')"));
  const v0 = await js("const t=document.querySelector('.modal [data-f=paste-text]'); return [t.value, document.activeElement===t, document.querySelector('.modal').innerText]");
  if (v0[0] !== "echo pasted-one\necho pasted-two" || !v0[1] || !/2 lines/.test(v0[2])) throw new Error(JSON.stringify(v0));
  // Edit: change the second line, then Shift+Enter adds a third, Enter pastes.
  await js("const t=document.querySelector('.modal [data-f=paste-text]'); t.value='echo pasted-one\\necho pasted-EDITED'; t.selectionStart=t.selectionEnd=t.value.length; t.dispatchEvent(new Event('input'))");
  await keys([SHIFT, ENTER]);
  await keys(["e", "c", "h", "o", " ", "x", "3"]);
  const v1 = await js("return [document.querySelector('.modal [data-f=paste-text]').value, document.querySelector('.modal').innerText]");
  if (v1[0] !== "echo pasted-one\necho pasted-EDITED\necho x3" || !/3 lines/.test(v1[1])) throw new Error("shift+enter " + JSON.stringify(v1));
  await shot("paste-review");
  await keys([ENTER]);
  // bash holds a paste at the prompt until Enter (bracketed paste).
  await waitFor("in terminal", async () => (await termText()).includes("echo x3"), 5000);
  await focusTerm(); await keys([ENTER]);
  await waitFor("pasted", async () => { const r = await rows(); return r.includes("pasted-EDITED") && r.includes("pasted-one") && r.includes("x3"); }, 5000);
  await sleep(300);
  if (await js("return !!document.querySelector('.modal')")) throw new Error("dialog still open");
  if ((await rows()).includes("pasted-two")) throw new Error("original text was pasted");
  ok("multi-line paste opens in an editable box (2 lines); edited it, Shift+Enter added a line (3 lines), Enter pasted the edited text");
  // Esc cancels.
  await js(`const dt=new DataTransfer(); dt.setData('text/plain','echo nope-a\\necho nope-b'); document.querySelector('.tab-content:not(.hidden) .pane.focused').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));`);
  await waitFor("paste review 2", () => js("return !!document.querySelector('.modal [data-f=paste-text]')"));
  await keys([ESC]); await sleep(500);
  if ((await termText()).includes("nope-a")) throw new Error("Esc pasted");
  ok("Esc cancels the paste");

  // 2. Scroll down button.
  await focusTerm();
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "for i in $(seq 1 160); do echo tick-$i; sleep 0.05; done" + ENTER);
  await waitFor("output", async () => (await rows()).some((r) => r === "tick-80"), 15000);
  if ((await downBtn()).shown) throw new Error("button shown at the bottom");
  // Scroll up with the mouse wheel.
  await js("const s=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-screen'); for(let i=0;i<5;i++) s.dispatchEvent(new WheelEvent('wheel',{deltaY:-200,deltaMode:0,bubbles:true,cancelable:true}))");
  await waitFor("button", async () => (await downBtn())?.shown, 3000);
  await sleep(400); // let the wheel scroll settle
  const top1 = (await rows())[0];
  await sleep(1500);
  const top2 = (await rows())[0];
  const st = await downBtn();
  if (top1 !== top2) throw new Error(`view moved while scrolled up: ${top1} -> ${top2}`);
  if (!st.isNew) throw new Error("no new-output mark");
  await shot("scroll-down");
  ok(`scrolled up: the view stays put while output keeps coming (top line "${top1}"), and "Scroll down" shows`);
  await js("document.querySelector('.tab-content:not(.hidden) .pane.focused .scroll-down').click()");
  await waitFor("hidden", async () => !(await downBtn()).shown, 2000);
  await waitFor("follows", async () => (await rows()).some((r) => r === "tick-160"), 15000);
  if ((await downBtn()).shown) throw new Error("button came back while following");
  ok("Scroll down goes to the bottom, the button hides, and new lines are followed again (saw tick-160)");

  // 3. Macro review: Enter runs.
  await js("document.querySelector('.rail button[data-panel=macros]').click()");
  await clickText("#panel-macros .toolbar button", "+ Macro");
  await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=macro-script]')"));
  await js(`document.querySelector('.modal [data-f=macro-name]').value='Review me'; const t=document.querySelector('.modal [data-f=macro-script]'); t.value='echo review-ran'; t.dispatchEvent(new Event('input')); [...document.querySelectorAll('.modal label.check')].find(l=>/Edit the whole command/.test(l.textContent)).querySelector('input').checked=true;`);
  await clickText(".modal button", "Save");
  await waitFor("saved", () => js(`return !!(${macroRow("Review me")})`));
  await focusTerm();
  await js(`(${macroRow("Review me")}).click()`);
  await waitFor("review", () => js("return !!document.querySelector('.modal textarea.mono') && document.activeElement===document.querySelector('.modal textarea.mono')"));
  await js("const t=document.querySelector('.modal textarea.mono'); t.selectionStart=t.selectionEnd=t.value.length");
  await keys([SHIFT, ENTER]); await keys([..."echo review-two"]);
  await shot("macro-review");
  await keys([ENTER]);
  await waitFor("ran", async () => { const r = await rows(); return r.includes("review-ran") && r.includes("review-two"); }, 5000);
  if (await js("return !!document.querySelector('.modal')")) throw new Error("dialog still open");
  ok("macro review: Shift+Enter added a line, Enter ran both lines");
} catch (e) { await shot("fail").catch(()=>{}); console.log(JSON.stringify(await termText().catch(()=>""))); throw e; } finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

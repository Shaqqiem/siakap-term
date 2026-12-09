// 0.12.3: Ctrl+C / Ctrl+V in the terminal, macro warnings.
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
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("prompt", async () => /\$\s*$/m.test(await termText()), 15000);
  const st0 = await js("return {bar:document.getElementById('status-bar').classList.contains('hidden'), badge:document.querySelectorAll('.tab .tab-kind').length}");
  if (st0.bar || st0.badge !== 1) throw new Error("local tab bar/badge " + JSON.stringify(st0));
  ok("Local tab: kind icon and its own status bar");

  await js("const b=document.querySelector('.rail button[data-panel=sessions]'); if(b.getAttribute('aria-pressed')!=='true') b.click()"); await sleep(400);
  await type("#panel-sessions input[type=search]", "siakaptest@127.0.0.1:2222");
  await waitFor("quick row", () => js("return document.querySelector('#panel-sessions .quick-connect')?.textContent"));
  const row = await js("return document.querySelector('#panel-sessions .quick-connect').textContent");
  await shot("quick-row");
  await type("#panel-sessions input[type=search]", ENTER);
  await waitFor("host key", () => js("const h=document.querySelector('.modal h2');return h&&/First connection|host key/i.test(h.textContent)"), 20000);
  await clickText(".modal button", "Trust and connect");
  await waitFor("password", () => js("return !!document.querySelector('.modal input[type=password]')"), 20000);
  await type(".modal input[type=password]", "Test-pass-123" + ENTER);
  await waitFor("ssh", async () => (await termText()).includes("siakaptest@"), 20000);
  ok(`Quick connect from search: row "${row}", Enter connected`);

  const st = await waitFor("bar", () => js("const b=document.getElementById('status-bar');return !b.classList.contains('hidden')&&/poly1305|gcm|ctr/.test(b.textContent)&&b.textContent"));
  const badge = await js("return document.querySelector('.tab.active .tab-kind')?.title");
  if (badge !== "SSH") throw new Error("badge " + badge);
  await shot("status-bar");
  ok(`SSH tab: badge "${badge}", status bar "${st}"`);

  await js("[...document.querySelectorAll('.tab .tab-select')][0].click()"); await sleep(300);
  if (await js("return /poly1305|gcm|ctr/.test(document.getElementById('status-bar').textContent)")) throw new Error("SSH cipher stays on local tab");
  ok("Switching back to the local tab shows the local bar");
  // Save the quick-connect tab as a session from the tab's right-click menu.
  const tabMenuOpen = (i) => js("const t=[...document.querySelectorAll('#tabs .tab')][arguments[0]]; const r=t.getBoundingClientRect(); t.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.x+20,clientY:r.y+10})); return [...document.querySelectorAll('.menu [role=menuitem], .menu button')].map(b=>b.textContent.trim())", [i]);
  const items = await tabMenuOpen(1);
  if (!items.includes("Save as session...")) throw new Error("menu " + items);
  await clickText(".menu button, .menu [role=menuitem]", "Save as session...");
  await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=name]')"));
  const pre = await js("const q=f=>document.querySelector('.modal [data-f='+f+']'); return {host:q('host')?.value, user:q('user')?.value, port:q('port')?.value, pw:q('password')?.value}");
  if (pre.host !== "127.0.0.1" || pre.user !== "siakaptest" || pre.port !== "2222" || pre.pw) throw new Error("prefill " + JSON.stringify(pre));
  await shot("save-as-session");
  await js("const n=document.querySelector('.modal [data-f=name]'); n.value='lab box'; n.dispatchEvent(new Event('input'))");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent.trim()==='Save')?.click()");
  await waitFor("saved", () => js("return !document.querySelector('.modal')"));
  const list = JSON.parse(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('sessions_list').then(r=>cb(JSON.stringify(r.sessions.map(s=>[s.name,s.host,s.port,s.hasPassword]))))"));
  const after = await tabMenuOpen(1); await keys([ESC]);
  if (!list.some(x => x[0] === "lab box" && x[1] === "127.0.0.1" && x[2] === 2222 && x[3] === false)) throw new Error("not saved " + JSON.stringify(list));
  if (after.includes("Save as session...")) throw new Error("still offered after saving");
  const local = await tabMenuOpen(0); await keys([ESC]);
  if (!local.includes("Save as session...")) throw new Error("local tab menu " + local);
  ok(`Save as session: prefilled ${pre.user}@${pre.host}:${pre.port}, no password, saved "lab box", menu item gone afterwards; offered on the local tab too`);

  ok("done");
} catch (e) { await shot("fail").catch(() => {}); throw e; } finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

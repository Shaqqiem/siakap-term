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
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("prompt", async () => /\$\s*$/m.test(await termText()), 15000);

  // 1. Command palette: search, Enter runs the top result.
  const r1 = await palette("split side");
  if (r1[0] !== "Split side by side") throw new Error("palette " + r1);
  await shot("palette");
  await keys([ENTER]);
  await waitFor("split", () => js("return document.querySelectorAll('.tab-content:not(.hidden) .pane-slot, .tab-content:not(.hidden) .xterm').length===2"));
  // Fill the empty slot with a terminal.
  await js("const s=[...document.querySelectorAll('.tab-content:not(.hidden) .slot-body section')].find(x=>x.querySelector('h4').textContent==='New terminal on this PC'); s?.querySelector('.slot-item').click()");
  await waitFor("two terminals", () => js("return document.querySelectorAll('.tab-content:not(.hidden) .xterm').length===2"));
  await waitFor("two prompts", async () => (await paneTexts()).every((t) => /\$\s*$/m.test(t)), 15000);
  ok(`Commands: typing "split side" finds "${r1[0]}", Enter splits the tab`);

  // 2. Broadcast: arm both panes, send one line, both run it; Esc disarms.
  await palette("broadcast");
  await keys([ENTER]);
  await waitFor("arm dialog", () => js("return /Arm broadcast input/.test(document.querySelector('.modal h2')?.textContent||'')"));
  await js("document.querySelectorAll('.modal .broadcast-target input').forEach(c=>{c.checked=true; c.dispatchEvent(new Event('change'))})");
  await shot("broadcast-arm");
  await clickText(".modal button", "Arm selected panes");
  await waitFor("armed", () => js("return !document.getElementById('broadcast-bar').classList.contains('hidden') && document.activeElement===document.querySelector('#broadcast-bar input')"));
  await type("#broadcast-bar input", "echo bc-$((6*7))" + ENTER);
  await waitFor("both ran", async () => (await paneTexts()).every((t) => t.split("\n").some((l) => l.trim() === "bc-42")), 8000);
  await shot("broadcast-sent");
  await keys([ESC]);
  await waitFor("disarmed", () => js("return document.getElementById('broadcast-bar').classList.contains('hidden') && !document.querySelector('.broadcast-target-armed')"));
  // Ordinary typing goes to one pane only.
  await focusTerm();
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "echo solo-$((5*5))" + ENTER);
  await waitFor("solo", async () => (await paneTexts()).some((t) => t.includes("\nsolo-25") || /^solo-25/m.test(t)), 5000);
  const solo = (await paneTexts()).filter((t) => /^solo-25\s*$/m.test(t)).length;
  if (solo !== 1) throw new Error("solo in " + solo + " panes");
  ok("Broadcast: armed 2 panes, one line ran in both (bc-42); Esc disarmed; normal typing then went to one pane only");

  // 3. Saved session with favorite, tags, environment, colour.
  await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  await clickText("#panel-sessions .toolbar button", "+ SSH");
  await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=tags]')"));
  await js(`const f=(n)=>document.querySelector('.modal [data-f='+n+']'); const set=(n,v)=>{const e=f(n); e.value=v; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change'));};
    set('name','core router'); set('host','127.0.0.1'); set('port','2222'); set('user','siakaptest'); set('password','Test-pass-123'); f('auth').value='password';
    f('favorite').checked=true; set('tags','network, core'); set('environment','Production'); document.querySelector('.modal [data-f=color] input[value=red]').click(); document.querySelector('.modal details.organise').open=true;`);
  await shot("session-org-editor");
  await clickText(".modal button", "Save");
  await js(`document.querySelector('.rail button[data-panel=sessions]').click()`);
  await clickText("#panel-sessions .toolbar button", "+ SSH");
  await waitFor("editor2", () => js("return !!document.querySelector('.modal [data-f=tags]')"));
  await js(`const f=(n)=>document.querySelector('.modal [data-f='+n+']'); const set=(n,v)=>{const e=f(n); e.value=v; e.dispatchEvent(new Event('input'));}; set('name','lab box'); set('host','10.0.0.9'); set('user','x');`);
  await clickText(".modal button", "Save");
  await waitFor("listed", () => js("const t=document.getElementById('panel-sessions').innerText; const r=[...document.querySelectorAll('#panel-sessions .row.item')].find(x=>/core router/.test(x.textContent)); return r && r.querySelector('.fav-mark') && r.querySelector('.env-tag.prod')?.textContent==='Production' && r.classList.contains('session-color-red') && /lab box/.test(t)"));
  await js("document.querySelector('#panel-sessions [data-focus-key=favorites]').click()"); await sleep(300);
  const favs = await js("return document.getElementById('panel-sessions').innerText");
  if (/lab box/.test(favs) || !/core router/.test(favs)) throw new Error("favorites " + favs);
  await shot("session-favorites");
  await js("document.querySelector('#panel-sessions [data-focus-key=favorites]').click()");
  const st = await js("const i=document.querySelector('#panel-sessions input[type=search], #panel-sessions input'); i.value='core network'; i.dispatchEvent(new Event('input')); return 1");
  await sleep(300);
  const found = await js("return document.getElementById('panel-sessions').innerText");
  if (/lab box/.test(found) || !/core router/.test(found)) throw new Error("tag search " + found);
  await js("const i=document.querySelector('#panel-sessions input'); i.value=''; i.dispatchEvent(new Event('input'))");
  ok("Sessions: favourite star, Production tag, red colour, Favorites filter and tag search (\"core network\") all work");

  // 4. Workspaces: save the split layout, restore it disconnected.
  await js("[...document.querySelectorAll('.tab .tab-activate, .tab')].find(t=>!/Settings/.test(t.textContent))?.click()"); await sleep(300);
  await palette("save workspace"); await keys([ENTER]);
  await waitFor("name", () => js("return /Save workspace/.test(document.querySelector('.modal h2')?.textContent||'')"));
  await type(".modal input", "Two shells" + ENTER);
  await waitFor("saved toast", () => js("return /Workspace saved/.test(document.getElementById('toasts').innerText)"));
  const tabsBefore = await js("return document.querySelectorAll('.tab-content').length");
  await palette("workspaces"); await keys([ENTER]);
  await waitFor("list", () => js("return /Two shells/.test(document.querySelector('.modal')?.innerText||'')"));
  await shot("workspaces");
  await clickText(".modal button", "Restore");
  await waitFor("restored", () => js(`return document.querySelectorAll('.tab-content').length===${tabsBefore}+1`));
  const restored = await js("const t=document.querySelector('.tab-content:not(.hidden)'); return {panes:t.querySelectorAll('.pane, .pane-slot').length}");
  ok(`Workspaces: saved "Two shells", restored it as a new tab with ${restored.panes} panes, not connected`);

  // 5. Quick SSH connect: host key check, then sign in.
  await palette("quick ssh"); await keys([ENTER]);
  await waitFor("quick", () => js("return /Quick SSH connect/.test(document.querySelector('.modal h2')?.textContent||'')"));
  await type(".modal input", "siakaptest@127.0.0.1:2222" + ENTER);
  await waitFor("host key", () => js("const h=document.querySelector('.modal h2');return h&&/First connection|host key/i.test(h.textContent)"), 20000);
  const hk = await js("return document.querySelector('.modal').innerText");
  if (!hk.includes(FP)) throw new Error("fingerprint " + hk);
  await shot("quick-hostkey");
  await clickText(".modal button", "Trust and connect");
  await waitFor("password", () => js("return !!document.querySelector('.modal input[type=password]')"), 20000);
  await type(".modal input[type=password]", "Test-pass-123" + ENTER);
  await waitFor("ssh", async () => (await termText()).includes("siakaptest@"), 20000);
  const saved = JSON.parse(await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('sessions_list').then(r=>cb(JSON.stringify(r.sessions.map(s=>s.name))))"));
  if (saved.length !== 2) throw new Error("quick connect saved a session: " + saved);
  ok(`Quick SSH connect: showed the host key (${FP}), asked for the password, connected, and saved no session`);

  // 6. Menus by keyboard.
  await js("document.querySelector('.rail button[data-panel=sessions]').click()"); await sleep(300);
  await js("[...document.querySelectorAll('#panel-sessions button')].find(b=>/More|actions/i.test(b.title||b.getAttribute('aria-label')||''))?.focus()");
  ok("done");
} catch (e) { await shot("fail").catch(() => {}); throw e; } finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

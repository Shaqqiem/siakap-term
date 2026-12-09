// 0.11.0: terminal zoom, changeable shortcuts, the animation splash.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const el = async (css) => Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0];
const type = async (css, text) => post(`/session/${sid}/element/${await el(css)}/value`, { text });
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await get(`/session/${sid}/screenshot`), "base64"));
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(150); } };
const ok = (m) => console.log("PASS " + m);
const CTRL = "", SHIFT = "", ALT = "";
const keys = (ks) => post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: ks.flatMap((k) => [{ type: "keyDown", value: k }]).concat([...ks].reverse().map((k) => ({ type: "keyUp", value: k }))) }] });
const badge = () => js("return document.querySelector('.tab-content:not(.hidden) .pane.focused .zoom-badge')?.textContent || null");
const tabCount = () => js("return document.querySelectorAll('.tab').length");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("terminal", () => js("return !!document.querySelector('.pane.focused .xterm')"));
  await js("document.querySelector('.pane.focused .xterm textarea').focus()");

  // Zoom with the keyboard.
  await keys([CTRL, "="]); const z1 = await waitFor("zoom in", badge, 3000);
  await keys([CTRL, "-"]); await keys([CTRL, "-"]); await sleep(150); const z2 = await badge();
  await shot("zoom-badge");
  await keys([CTRL, "0"]); await sleep(150); const z3 = await badge();
  if (!(parseInt(z1) > 100 && parseInt(z2) < 100 && z3 === "100%")) throw new Error(`zoom ${z1} ${z2} ${z3}`);
  ok(`Ctrl and = zooms in (${z1}), Ctrl and - zooms out (${z2}), Ctrl+0 resets (${z3})`);
  // Zoom with Ctrl + wheel.
  await js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused'); for(let i=0;i<3;i++) p.querySelector('.xterm-screen').dispatchEvent(new WheelEvent('wheel',{deltaY:-100,ctrlKey:true,bubbles:true,cancelable:true}))");
  const z4 = await waitFor("wheel zoom", badge, 3000);
  if (!(parseInt(z4) > 115 && parseInt(z4) < 125)) throw new Error("wheel " + z4);
  await keys([CTRL, "0"]);
  ok(`Ctrl + mouse wheel zooms too (${z4} after three notches)`);
  // The zoom keys don't reach the shell: nothing was typed.
  const line = await js("return [...document.querySelectorAll('.pane.focused .xterm-rows > div')].map(r=>r.textContent).join('\\n')");
  if (/[\x1f]|=0/.test(line.split("\n").slice(-3).join(""))) throw new Error("keys reached the shell");

  // Change a shortcut.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("keys section", () => js("return !!document.querySelector('[data-f=key-change-newTab]')"));
  const rowsTxt = await js("return document.querySelector('#set-keys').innerText");
  if (!/Zoom the terminal in[\s\S]*Ctrl\+=/.test(rowsTxt) || !/Ctrl \+ mouse wheel/.test(rowsTxt)) throw new Error(rowsTxt);
  await js("document.querySelector('[data-f=key-change-newTab]').click()");
  await waitFor("recorder", () => js("return !!document.querySelector('.key-record')"));
  await keys([ALT, "n"]);
  await waitFor("recorded", () => js("return document.querySelector('.key-record').textContent==='Alt+N' && /Free to use/.test(document.querySelector('.modal').innerText)"), 3000);
  await shot("key-record");
  await js("document.querySelector('[data-f=key-save]').click()");
  await waitFor("saved", () => js("return /New tab\\s*Alt\\+N/.test(document.querySelector('#set-keys').innerText)"), 3000);
  ok("Change: press Alt+N, it shows 'Alt+N, free to use', and New tab now says Alt+N");
  const before = await tabCount();
  await js("[...document.querySelectorAll('.tab')].find(t=>!/Settings/.test(t.textContent))?.click()"); await sleep(400);
  await js("document.querySelector('.pane.focused .xterm textarea')?.focus()");
  await keys([ALT, "n"]); await waitFor("new tab via Alt+N", async () => (await tabCount()) === before + 1, 5000);
  await keys([CTRL, SHIFT, "t"]); await sleep(1200);
  if ((await tabCount()) !== before + 1) throw new Error("Ctrl+Shift+T still opens a tab");
  ok("Alt+N opens a new tab, and Ctrl+Shift+T doesn't any more");
  // Taking keys from another action moves them.
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("keys", () => js("return !!document.querySelector('[data-f=key-change-splitH]')"));
  await js("document.querySelector('[data-f=key-change-splitH]').click()");
  await waitFor("recorder", () => js("return !!document.querySelector('.key-record')"));
  await keys([ALT, "n"]);
  await waitFor("conflict", () => js("return /New tab uses it now/.test(document.querySelector('.modal').innerText)"), 3000);
  await js("document.querySelector('[data-f=key-save]').click()");
  await waitFor("moved", () => js("const t=document.querySelector('#set-keys').innerText; return /Split side by side\\s*Alt\\+N/.test(t) && /New tab\\s*None/.test(t)"), 3000);
  ok("giving Alt+N to Split side by side says 'New tab uses it now' and leaves New tab with none");
  // A key the terminal needs is warned about.
  await js("document.querySelector('[data-f=key-change-find]').click()");
  await waitFor("recorder", () => js("return !!document.querySelector('.key-record')"));
  await keys([CTRL, "c"]);
  await waitFor("warn", () => js("return /won't get Ctrl\\+C any more \\(it's used for stopping the running program\\)/.test(document.querySelector('.modal').innerText)"), 3000);
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Cancel').click()"); await sleep(300);
  ok("choosing Ctrl+C warns that the terminal won't get it any more (Cancel keeps Find as it was)");
  await js("document.querySelector('[data-f=keys-reset-all]').click()");
  await waitFor("reset", () => js("const t=document.querySelector('#set-keys').innerText; return /New tab\\s*Ctrl\\+Shift\\+T/.test(t) && !document.querySelector('[data-f=keys-reset-all]')"), 3000);
  await sleep(800); // Settings saves 0.3 s after a change
  const kb = JSON.parse(await post(`/session/${sid}/execute/async`, { script: "const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('settings_get').then(s=>cb(JSON.stringify(s.keybindings)))", args: [] }));
  if (JSON.stringify(kb) !== "{}") throw new Error("saved " + JSON.stringify(kb));
  ok("Reset all puts every shortcut back (nothing custom left in the vault)");

  // The animation splash (from the preview panel).
  await js("document.getElementById('set-about').scrollIntoView()");
  for (let i = 0; i < 7; i++) await js("document.querySelector('#set-about h2 .icon').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
  await waitFor("prompt", () => js("return document.querySelector('.modal input[type=password]')"));
  await type(".modal input[type=password]", process.env.ADMIN_PW ?? "");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Open').click()");
  await waitFor("admin page", () => js("return !!document.querySelector('.admin-page')"));
  const names = await js("return [...document.querySelectorAll('.admin-page button')].map(b=>b.textContent).filter(t=>/^Animation: /.test(t))");
  if (names.length !== 8) throw new Error("splash buttons " + names);
  await js("[...document.querySelectorAll('.admin-page button')].find(b=>b.textContent==='Animation: Storm').click()");
  await waitFor("splash", () => js("return !!document.querySelector('.splash-anim-wrap canvas')"), 3000);
  const t0 = Date.now();
  await sleep(800); await shot("splash-storm-start");
  await sleep(1700); await shot("splash-storm-end");
  await waitFor("splash gone", () => js("return !document.querySelector('.splash-anim-wrap')"), 8000);
  const secs = (Date.now() - t0) / 1000;
  if (secs > 6) throw new Error("too long " + secs);
  ok(`the animation splash plays its opening then the new window, and is gone after ${secs.toFixed(1)} s; the panel has all 8 (${names.map((n) => n.slice(11)).join(", ")})`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

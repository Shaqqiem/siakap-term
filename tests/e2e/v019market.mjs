// 0.19: plugin sources: a GitHub repository (here a fake GitHub API on this PC) listing plugins.
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
let sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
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
const save = (patch) => ajs(`const cb=arguments[arguments.length-1]; const I=window.__TAURI_INTERNALS__; I.invoke('settings_get').then(s=>I.invoke('settings_save',{settings:Object.assign(s,${JSON.stringify(patch)})})).then(r=>cb(r),e=>cb({err:String(e)}))`);
const rect = (sel) => js(`const e=document.querySelector(${JSON.stringify(sel)}); if(!e||e.offsetParent===null&&getComputedStyle(e).position!=='fixed') return null; const r=e.getBoundingClientRect(); return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}`);
const btn = (label) => `[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent===${JSON.stringify(label)})`;
const toasts = () => js("return [...document.querySelectorAll('.toast')].map(t=>t.textContent)");
const sec = () => js("return document.querySelector('.admin-plugins')?.innerText ?? ''");
const clickIn = (text) => js(`const b=[...document.querySelectorAll('.admin-plugins button')].find(b=>b.textContent===${JSON.stringify(text)}); if(!b) return false; b.click(); return true;`);
const scriptLoads = (id) => ajs(`const cb=arguments[0]; const s=document.createElement('script'); s.src=(navigator.userAgent.includes('Windows')?'http://siakapplugin.localhost/':'siakapplugin://localhost/')+${JSON.stringify(id)}+'.js'; s.onload=()=>cb('load'); s.onerror=()=>cb('error'); document.head.append(s);`);
const seen = () => js("window.__seen ??= new Set(); for (const t of document.querySelectorAll('.toast')) window.__seen.add(t.textContent); if (!window.__obs) { window.__obs = new MutationObserver(() => { for (const t of document.querySelectorAll('.toast')) window.__seen.add(t.textContent); }); window.__obs.observe(document.body, { childList: true, subtree: true }); } return [...window.__seen]");
const PW = "correct horse battery";
const panelText = () => js("return document.querySelector('.plugin-panel')?.textContent ?? ''");
const order = () => js("return [...document.querySelector('.rail').children].filter(x=>x.tagName==='BUTTON'&&x.getBoundingClientRect().height>0).map(x=>x.id||x.dataset.panel?.replace(/^plugin-.*/,'Proxy')||x.dataset.panel).join(',')");
const center = (sel) => js(`const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [Math.round(r.left+r.width/2), Math.round(r.top+r.height/2)]`);
import http from "node:http";
import { createHash } from "node:crypto";
const TOKEN = "ghp_test0123456789abcdefABCDEF";
const plugin = (v) => `// @name        Clock\n// @version     ${v}\n// @author      me\n// @description Market test plugin\nwindow.__clockRuns = (window.__clockRuns || 0) + 1;\nwindow.__clockVer = "${v}";\nsiakap.addButton({ label: "Clock", onClick: () => {} });\n`;
let files = {};
const setVersion = (v) => {
  files = { "plugins/clock.js": plugin(v), "plugins/bad.js": "// @name Bad\n// @version 1.0\n// @author me\nwindow.__bad = 1;\n" };
  const sha = (t) => createHash("sha256").update(t).digest("hex");
  files["index.json"] = JSON.stringify({ format: 1, plugins: [
    { name: "Clock", version: v, author: "me", description: "Market test plugin", file: "plugins/clock.js", sha256: sha(files["plugins/clock.js"]) },
    { name: "Bad", version: "1.0", author: "me", description: "Its checksum is wrong", file: "plugins/bad.js", sha256: "0".repeat(64) },
  ] });
};
setVersion("2.1");
const reqs = [];
const srv = http.createServer((req, res) => {
  const m = req.url.match(/^\/api\/v3\/repos\/acme\/plugins\/contents\/([^?]+)/);
  reqs.push({ url: req.url, auth: req.headers.authorization ?? "", accept: req.headers.accept ?? "" });
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return res.writeHead(404).end();
  if (!m || !(m[1] in files)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": "application/octet-stream" }).end(files[m[1]]);
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const SRC = `http://127.0.0.1:${srv.address().port}/acme/plugins`;
const clockBtns = () => js("return document.querySelectorAll('.plugin-btn[data-key^=\"Clock|\"]').length");
const marketBtn = (f, name) => `[...document.querySelectorAll('.modal [data-f=${f}]')].find(b=>b.title.includes(${JSON.stringify(name)}))`;
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", PW); await type("#lock-pass2", PW);
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings", () => js("return !!document.querySelector('.settings-nav')"));
  await clickText(".set-nav-item", "Security");
  await waitFor("sources", () => js("return !!document.querySelector('[data-f=source-add]')"));

  // Adding: bad input is refused in the dialog; a link with a token is saved, the token never shown again.
  await js("document.querySelector('[data-f=source-add]').click()");
  await waitFor("dialog", () => js("return !!document.querySelector('[data-f=source-repo]')"));
  await type("[data-f=source-repo]", "ftp://example.com/a/b");
  await js("document.querySelector('[data-f=source-add-ok]').click()");
  await waitFor("refused", () => js("return /Only https/.test(document.querySelector('.modal .error').textContent)"));
  await js("document.querySelector('[data-f=source-repo]').value=''");
  await type("[data-f=source-repo]", SRC);
  await type("[data-f=source-token-input]", TOKEN);
  await shot("market-add");
  await js("document.querySelector('[data-f=source-add-ok]').click()");
  await waitFor("listed", () => js(`return document.querySelector('.plugin-sources')?.textContent.includes(${JSON.stringify(SRC)}) && /Access token saved/.test(document.querySelector('.plugin-sources').textContent)`));
  if (await js(`return document.body.innerHTML.includes(${JSON.stringify(TOKEN)})`)) throw new Error("token in the page");
  if (reqs.length) throw new Error("the source was read before Browse was clicked");
  ok("a source is added (bad links refused), its token kept out of the page, and nothing is fetched yet");

  await js("document.querySelector('[data-f=market-browse]').click()");
  await waitFor("market", () => js("return !!document.querySelector('.modal [data-f=market-summary]')"));
  await shot("market-browse");
  if (!reqs.every((r) => r.auth === `Bearer ${TOKEN}` && /vnd\.github\.raw/.test(r.accept))) throw new Error("request: " + JSON.stringify(reqs));
  await js(`${marketBtn("market-install", "Clock")}.click()`);
  await waitFor("confirm", () => js("return /Clock 2\\.1/.test(document.querySelectorAll('.modal')[1]?.innerText ?? '') && /From http/.test(document.querySelectorAll('.modal')[1].innerText)"));
  await js(`${btn("Install")}.click()`);
  await waitFor("ran", () => js("return window.__clockRuns===1 && window.__clockVer==='2.1'"));
  await waitFor("installed state", () => js("return document.querySelector('.modal [data-f=market-installed]')?.textContent==='Installed'"));
  if ((await clockBtns()) !== 1) throw new Error("clock buttons " + (await clockBtns()));
  ok("Browse lists the source's plugins; Install downloads, asks, installs and starts one at once");

  await js(`${marketBtn("market-install", "Bad")}.click()`);
  await waitFor("bad refused", async () => (await toasts()).some((t) => /doesn't match the checksum/.test(t)));
  if (await js("return window.__bad===1 || document.querySelectorAll('.modal').length>1")) throw new Error("bad plugin went further");
  ok("a file that doesn't match the index's checksum is refused before anything is asked");

  await js(`${btn("Close")}.click()`);
  setVersion("2.2");
  await js("document.querySelector('[data-f=market-browse]').click()");
  await waitFor("update offered", () => js("return /1 update available/.test(document.querySelector('.modal [data-f=market-summary]')?.textContent ?? '')"));
  await js(`${marketBtn("market-update", "Clock")}.click()`);
  await waitFor("update confirm", () => js("return /Update Clock/.test(document.querySelectorAll('.modal')[1]?.innerText ?? '')"));
  await js(`${btn("Update")}.click()`);
  await waitFor("updated", () => js("return window.__clockRuns===2 && window.__clockVer==='2.2'"));
  if ((await clockBtns()) !== 1) throw new Error("clock buttons after update " + (await clockBtns()));
  await waitFor("up to date", () => js("return /up to date/.test(document.querySelector('.modal [data-f=market-summary]')?.textContent ?? '')"));
  await shot("market-updated");
  ok("a newer version in the source shows as an update and replaces the running plugin");

  await js(`${btn("Close")}.click()`);
  await js("document.querySelector('[data-f=source-remove]').click()");
  await waitFor("remove confirm", () => js("return !!document.querySelector('.modal')"));
  await js(`${btn("Remove")}.click()`);
  await waitFor("source gone", () => js("return /No sources yet/.test(document.querySelector('.plugin-sources').textContent)"));
  if ((await clockBtns()) !== 1) throw new Error("removing the source removed the plugin");
  ok("removing a source keeps the plugins installed from it");
} catch (e) {
  console.log("Error: " + e.message); console.log("TOASTS", JSON.stringify(await toasts().catch(() => null)));
  await shot("market-fail").catch(() => {});
  process.exitCode = 1;
} finally {
  srv.close();
  await fetch(`${D}/session/${sid}`, { method: "DELETE" }).catch(() => {});
}

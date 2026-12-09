// End-to-end test of the serial console against a fake switch on /dev/ttyV0.
import { writeFileSync } from "node:fs";

async function skipTour(jsFn) {
  for (let i = 0; i < 25; i++) {
    const done = await jsFn("const b=document.querySelector('.tour-skip'); if(b){b.click(); return true;} return false;").catch(() => false);
    if (done) return;
    await new Promise((r) => setTimeout(r, 200));
  }
}

const [APP, OUT] = process.argv.slice(2);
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(desc, fn, ms = 15000) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn().catch(() => null);
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error(`timeout: ${desc}`);
    await sleep(200);
  }
}
async function shot(name) {
  await js("document.querySelectorAll('.toast').forEach(t=>t.remove())");
  await sleep(250);
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(await wd("GET", s("/screenshot")), "base64"));
}
async function els(css) {
  return (await wd("POST", s("/elements"), { using: "css selector", value: css })).map((v) => Object.values(v)[0]);
}
const type = async (css, text) => wd("POST", s(`/element/${(await els(css))[0]}/value`), { text });
const clickText = (sel, text) => js(`const e=[...document.querySelectorAll(arguments[0])].find(x=>x.textContent.trim()===arguments[1]); if(!e) return false; e.click(); return true;`, [sel, text]);
const termText = () => js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows');return p?p.innerText:''");
const ok = (m) => console.log(`PASS ${m}`);

sid = (await wd("POST", "/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
try {
  await wd("POST", s("/window/rect"), { x: 0, y: 0, width: 1440, height: 900 }).catch(() => {});
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery");
  await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"), 30000);
  await skipTour(js);

  // Serial consoles start from the + Serial button (no auto-listed ports).
  await waitFor("serial button", () => js("return [...document.querySelectorAll('#panel-sessions .toolbar button')].some(b=>b.textContent==='+ Serial')"));
  ok("sessions panel has a + Serial button");

  // Quick connect dialog.
  await clickText(".toolbar button", "+ Serial");
  await waitFor("dialog", () => js("const h=document.querySelector('.modal h2');return h&&h.textContent==='Serial console'"));
  await waitFor("ports loaded", () => js("return document.querySelectorAll('.modal .serial-form select')[0].options.length>0"));
  const bauds = await js("return [...document.querySelectorAll('.modal .serial-form select')[1].options].map(o=>o.textContent)");
  const defBaud = await js("return document.querySelectorAll('.modal .serial-form select')[1].value");
  if (!bauds.includes("9600") || !bauds.includes("115200") || !bauds.includes("921600") || !bauds.includes("Custom...")) throw new Error("baud list: " + bauds);
  if (defBaud !== "9600") throw new Error("default baud " + defBaud);
  await shot("serial-dialog-default");
  ok(`speed dropdown lists ${bauds.length - 1} rates plus Custom, default 9600`);

  // Choose Other... port, type /dev/ttyV0, pick 115200.
  await js(`const [p,b]=document.querySelectorAll('.modal .serial-form select'); p.value='__other__'; p.dispatchEvent(new Event('change')); b.value='115200'; b.dispatchEvent(new Event('change'));`);
  await type(".modal .serial-form input:not(.hidden)", "/dev/ttyV0");
  await js("document.querySelector('.modal details.advanced').open=true");
  await shot("serial-dialog");
  await clickText(".modal button", "Connect");
  await waitFor("port open", async () => (await js("return document.querySelector('.tab.active .dot').classList.contains('connected')")), 15000);
  const ta0 = (await els(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea"))[0];
  await wd("POST", s(`/element/${ta0}/value`), { text: "\n" });
  await waitFor("console banner", async () => (await termText()).includes("core-sw01#"), 15000);
  ok("serial console connects and shows the device prompt");
  const ta = (await els(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea"))[0];
  await wd("POST", s(`/element/${ta}/value`), { text: "show version\n" });
  await waitFor("show version", async () => (await termText()).includes("Version 15.2(7)E8"));
  await wd("POST", s(`/element/${ta}/value`), { text: "show ip interface brief\n" });
  await waitFor("sh ip int br", async () => (await termText()).includes("GigabitEthernet1/0/24"));
  ok("typed commands reach the device and output comes back");
  const tabTitle = await js("return document.querySelector('.tab.active').innerText");
  if (!tabTitle.includes("/dev/ttyV0")) throw new Error("tab title " + tabTitle);
  ok("tab is titled after the port");
  await shot("serial-console");

  // Splitting a serial tab adds empty panes; the port itself is never opened twice.
  await js("document.getElementById('btn-grid').click()");
  await waitFor("empty panes", () => js("return document.querySelectorAll('.tab-content:not(.hidden) .pane-slot').length===3 && document.querySelectorAll('.tab-content:not(.hidden) .xterm').length===1"));
  for (let i = 0; i < 3; i++) await js("document.querySelector('.tab-content:not(.hidden) .pane-slot .pane-close').click()");
  await waitFor("back to one", () => js("return document.querySelectorAll('.tab-content:not(.hidden) .pane-slot').length===0"));
  ok("splitting a serial tab adds empty panes instead of opening the port again");

  // Opening the same port twice fails cleanly (port is in use) — close first, then save as a session.
  await js("document.querySelector('.tab.active .tab-close').click()");
  await sleep(800);
  await clickText(".toolbar button", "+ Serial");
  await waitFor("dialog2", () => js("const p=document.querySelector('.modal .serial-form select');return p&&[...p.options].some(o=>o.value==='__other__')"));
  await js(`const [p,b]=document.querySelectorAll('.modal .serial-form select'); p.value='__other__'; p.dispatchEvent(new Event('change')); b.value='__other__'; b.dispatchEvent(new Event('change'));`);
  await type(".modal .serial-form .inline + input", "/dev/ttyV0");
  await js("const i=[...document.querySelectorAll('.modal .serial-form input[type=number]')][0]; i.value='250000';");
  await clickText(".modal button", "Save as session");
  await waitFor("editor", () => js("const h=document.querySelector('.modal h2');return h&&h.textContent==='New session'"));
  await js("document.querySelector('.modal [data-f=name]').value='core-sw01 console'");
  await js("document.querySelector('.modal [data-f=folder]').value='Network'");
  await clickText(".modal button", "Save");
  await waitFor("saved", () => js("return !document.querySelector('.modal') && document.body.innerText.includes('core-sw01 console')"));
  const sub = await js("return [...document.querySelectorAll('.row.item')].find(r=>r.textContent.includes('core-sw01 console')).innerText");
  if (!sub.includes("250000")) throw new Error("custom baud not saved: " + sub);
  ok("saved as a session with a custom speed (250000)");
  await js(`[...document.querySelectorAll('.row.item')].find(r=>r.textContent.includes('core-sw01 console')).querySelector('button[title^=Connect]').click()`);
  await waitFor("port open", async () => (await js("return document.querySelector('.tab.active .dot').classList.contains('connected')")), 15000);
  const ta2 = (await els(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea"))[0];
  await wd("POST", s(`/element/${ta2}/value`), { text: "\n" });
  await waitFor("console again", async () => (await termText()).includes("core-sw01#"), 15000);
  ok("saved serial session connects");
  await wd("POST", s(`/element/${ta2}/value`), { text: "show version\n" });
  await sleep(300);
  await wd("POST", s(`/element/${ta2}/value`), { text: "show ip interface brief\n" });
  await waitFor("final", async () => (await termText()).includes("GigabitEthernet1/0/24"));
  await sleep(300);
  await shot("serial");
} catch (e) {
  await shot("serial-failure").catch(() => {});
  console.log("TERM:", await termText().catch(() => ""));
  throw e;
} finally {
  await wd("DELETE", s("")).catch(() => {});
}

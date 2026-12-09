import { writeFileSync } from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const VER = JSON.parse((await import("node:fs")).readFileSync(new URL("../../package.json", import.meta.url),"utf8")).version;
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function session() {
  const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
  const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
  const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
  const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
  const shot = async (n) => { await sleep(400); const b = (await (await fetch(`${D}/session/${sid}/screenshot`)).json()).value; writeFileSync(`${OUT}/${n}.png`, Buffer.from(b, "base64")); };
  await post(`/session/${sid}/window/rect`, { x: 0, y: 0, width: 1440, height: 900 }).catch(() => {});
  const waitFor = async (d, fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
  const end = () => fetch(`${D}/session/${sid}`, { method: "DELETE" });
  return { js, type, shot, waitFor, end };
}
const ok = (m) => console.log("PASS " + m);
const kicker = (x) => x.js("return document.querySelector('.tour-kicker')?.textContent || ''");

// 1. New install: full tour.
let x = await session();
try {
  await x.waitFor("lock", () => x.js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await x.type("#lock-pass", "correct horse battery"); await x.type("#lock-pass2", "correct horse battery");
  await x.js("document.getElementById('lock-submit').click()");
  await x.waitFor("tour", async () => (await kicker(x)).startsWith("Tour"), 20000);
  const k = await kicker(x);
  const total = Number(k.match(/of (\d+)/)[1]);
  await x.shot("tour-1");
  const titles = [];
  for (let i = 0; i < total; i++) {
    titles.push(await x.js("return document.querySelector('.tour-card h3').textContent"));
    if (i === 1) await x.shot("tour-2-sessions");
    if (i === 6) await x.shot("tour-serial");
    await x.js("document.querySelector('.tour-card button.primary').click()");
    await sleep(250);
  }
  const gone = await x.js("return !document.querySelector('.tour-card')");
  if (!gone || total < 10) throw new Error(`full tour: ${total} steps, closed=${gone}`);
  ok(`new install: full tour with ${total} steps (${titles.slice(1, 5).join(", ")}, ...)`);
  const seen = await x.js("return localStorage.getItem('siakap.tour.seenVersion')");
  if (seen !== VER) throw new Error("seen=" + seen);
  ok("finishing the tour remembers version " + VER);
} finally { await x.end(); }
await sleep(1500);

// 2. Same version again: no tour.
x = await session();
try {
  await x.waitFor("unlock", () => x.js("return document.getElementById('lock-submit').textContent==='Unlock'"));
  await x.waitFor("splash gone", () => x.js("return !document.querySelector('.splash, .splash-anim-wrap')"), 15000);
  await x.type("#lock-pass", "correct horse battery");
  await x.js("document.getElementById('lock-submit').click()");
  await x.waitFor("app", () => x.js("return !document.getElementById('app').classList.contains('hidden')"), 30000);
  await sleep(2500);
  if (await x.js("return !!document.querySelector('.tour-card')")) throw new Error("tour shown again");
  ok("no tour when nothing changed");
  // Pretend the user last saw 0.2.0 (i.e. this start is an update from 0.2.0).
  await x.js("localStorage.setItem('siakap.tour.seenVersion','0.2.0')");
} finally { await x.end(); }
await sleep(1500);

// 3. Update from 0.2.0: only what's new.
x = await session();
try {
  await x.waitFor("unlock", () => x.js("return document.getElementById('lock-submit').textContent==='Unlock'"));
  await x.waitFor("splash gone", () => x.js("return !document.querySelector('.splash, .splash-anim-wrap')"), 15000);
  await x.type("#lock-pass", "correct horse battery");
  await x.js("document.getElementById('lock-submit').click()");
  await x.waitFor("whats new", async () => (await kicker(x)).startsWith("What's new"), 20000);
  const title = await x.js("return document.querySelector('.tour-card h3').textContent");
  const total = Number((await kicker(x)).match(/of (\d+)/)[1]);
  await x.shot("tour-whatsnew");
  const titles = [];
  for (let i = 0; i < total; i++) {
    titles.push(await x.js("return document.querySelector('.tour-card h3').textContent"));
    await x.js("document.querySelector('.tour-card button.primary').click()");
    await sleep(250);
  }
  if (title !== "What's new in " + VER || titles.includes("Sessions") || !titles.includes("Serial consoles")) throw new Error("whats new: " + titles.join(" | "));
  ok(`update: "${title}" shows only the ${total - 2} new items (${titles.slice(1, -1).join(", ")})`);
} finally { await x.end(); }

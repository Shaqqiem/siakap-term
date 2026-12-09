// Jump host + port forwards, set up through the session editor.
import net from 'node:net';
import fs from "node:fs";
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const get = async (p) => (await (await fetch(D + p)).json()).value;
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const el = async (css) => Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0];
const type = async (css, text) => post(`/session/${sid}/element/${await el(css)}/value`, { text });
const shot = async (n) => fs.writeFileSync(`${OUT}/${n}.png`, Buffer.from(await get(`/session/${sid}/screenshot`), "base64"));
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const rows = () => js("return [...document.querySelectorAll('.tab-content:not(.hidden) .pane.focused .xterm-rows')].map(r=>r.innerText).join('\\n')");
const keys = (ks) => post(`/session/${sid}/actions`, { actions: [{ type: "key", id: "k", actions: ks.flatMap((k) => [{ type: "keyDown", value: k }]).concat([...ks].reverse().map((k) => ({ type: "keyUp", value: k }))) }] });
const tcpBanner = (port, socks) => new Promise((res, rej) => {
  const s = net.connect(port, "127.0.0.1");
  let buf = Buffer.alloc(0), stage = socks ? 0 : 2;
  s.on("connect", () => { if (socks) s.write(Buffer.from([5, 1, 0])); });
  s.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    if (stage === 0 && buf.length >= 2) { buf = buf.subarray(2); stage = 1; const host = Buffer.from("localhost"); s.write(Buffer.concat([Buffer.from([5, 1, 0, 3, host.length]), host, Buffer.from([2222 >> 8, 2222 & 255])])); }
    if (stage === 1 && buf.length >= 10) { if (buf[1] !== 0) return rej(new Error("socks reply " + buf[1])); buf = buf.subarray(10); stage = 2; }
    if (stage === 2 && buf.includes(10)) { s.destroy(); res(buf.toString().trim()); }
  });
  s.on("error", rej);
  setTimeout(() => rej(new Error("banner timeout")), 10000);
});
const LPORT = 40000 + Math.floor(Math.random() * 5000), DPORT = LPORT + 7;
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  const newSsh = async () => { await js("[...document.querySelectorAll('button')].find(b=>b.textContent==='+ SSH').click()"); await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=host]')")); };
  const set = (pairs) => js(`const f=(n)=>document.querySelector('.modal [data-f='+n+']'); for (const [n,v] of ${JSON.stringify(pairs)}) { const e=f(n); e.value=v; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }`);

  // Bastion: the keyboard-interactive server, with its password saved.
  await newSsh();
  await set([["name", "bastion"], ["host", "127.0.0.1"], ["port", "2223"], ["user", "siakaptest"], ["password", "Test-pass-123"]]);
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Save').click()");
  await waitFor("saved", () => js("return !document.querySelector('.modal') && [...document.querySelectorAll('.row.item')].some(r=>r.textContent.includes('bastion'))"));

  // Inner box: reached through the bastion, with -L and -D.
  await newSsh();
  await set([["name", "inner box"], ["host", "127.0.0.1"], ["port", "2222"], ["user", "siakaptest"], ["password", "Test-pass-123"]]);
  await js("document.querySelector('.modal details.advanced').open=true");
  const opts = await js("return [...document.querySelector('.modal [data-f=jump]').options].map(o=>o.textContent)");
  if (!opts.some((o) => o.includes("bastion"))) throw new Error("jump list: " + opts);
  await js("const j=document.querySelector('.modal [data-f=jump]'); j.value=[...j.options].find(o=>o.textContent.includes('bastion')).value; j.dispatchEvent(new Event('change'))");
  const quick = async (t) => { await js(`const q=document.querySelector('.modal .fwd input[aria-label="Quick add forward"]'); q.value=${JSON.stringify(t)}; q.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); };
  await quick("-L 99999:x:1");
  const qerr = await js("return document.querySelector('.modal .fwd .error').textContent");
  if (!/Use -L/.test(qerr)) throw new Error("bad spec not refused");
  await quick(`-L ${LPORT}:127.0.0.1:2222`);
  await quick(`-D ${DPORT}`);
  await quick(`-L 0.0.0.0:${LPORT + 1}:127.0.0.1:2222`);
  const rowsN = await js("return document.querySelectorAll('.modal .fwd-row').length");
  const warn = await js("return [...document.querySelectorAll('.modal .fwd-note.warn')].map(n=>n.textContent).join(' ')");
  if (rowsN !== 3 || !/other machines/.test(warn)) throw new Error(`rows ${rowsN}, warn "${warn}"`);
  // Remove the public one again.
  await js("document.querySelectorAll('.modal .fwd-row')[2].querySelector('button[title=Remove]').click()");
  await js("document.querySelector('.modal .fwd-row').scrollIntoView()");
  await sleep(300); await shot("forwards-editor");
  ok(`editor: jump host list offers "bastion"; quick-add parses -L/-D, refuses a bad spec, warns about 0.0.0.0`);
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Save and connect').click()");

  // Two first-connection prompts: the bastion (2223), then the inner box (2222) reached through it.
  const trusted = [];
  for (let i = 0; i < 2; i++) {
    await waitFor("trust " + i, () => js("return [...document.querySelectorAll('.modal h2')].some(h=>h.textContent.includes('First connection'))"), 30000);
    trusted.push(await js("return (document.querySelector('.modal').textContent.match(/127\\.0\\.0\\.1:\\d{4}/)||[''])[0]"));
    await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Trust and connect').click()");
    await sleep(500);
  }
  await waitFor("connected", () => js("return document.querySelector('.tab.active .dot.connected')"), 30000);
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "echo inner-$((6*7)) $SSH_CONNECTION\n");
  await waitFor("echo", async () => (await rows()).includes("inner-42"), 15000);
  ok(`connected through the jump host (host keys asked for: ${trusted.join(", ")})`);
  await waitFor("fw toast", () => js("return [...document.querySelectorAll('.toast')].some(t=>/Forwarding for/.test(t.textContent))"), 10000);
  const ft = await js("return [...document.querySelectorAll('.toast')].find(t=>/Forwarding for/.test(t.textContent)).textContent");
  await shot("forwards-connected");
  const b1 = await tcpBanner(LPORT, false);
  const b2 = await tcpBanner(DPORT, true);
  if (!b1.startsWith("SSH-2.0") || !b2.startsWith("SSH-2.0")) throw new Error(b1 + " / " + b2);
  ok(`forwards started ("${ft.replace(/\s+/g, " ").slice(0, 110)}"); -L ${LPORT} and SOCKS ${DPORT} both reach the server's sshd ("${b1.slice(0, 20)}")`);

  // Closing the tab stops the forwards.
  await js("document.querySelector('.tab.active button[title^=Close], .tab.active .close')?.click()");
  await sleep(300);
  await js("[...document.querySelectorAll('.modal button')].find(b=>/^Close/.test(b.textContent))?.click()");
  await sleep(1500);
  const closed = await tcpBanner(LPORT, false).then(() => false, () => true);
  if (!closed) throw new Error("port still open after closing the tab");
  ok("closing the tab closes the forwarded ports");

  // A session can't use itself (through another) as a jump host.
  const ids = await ajs("const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('sessions_list').then(v=>cb(JSON.stringify(v.sessions.map(s=>[s.name,s.id]))),e=>cb(JSON.stringify(e)))");
  const m = Object.fromEntries(JSON.parse(ids));
  const loop = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('sessions_list').then(v=>{const b=v.sessions.find(s=>s.name==='bastion'); b.jumpSession=${JSON.stringify(m["inner box"])}; delete b.hasPassword; return window.__TAURI_INTERNALS__.invoke('session_save',{input:{session:b,password:null,clearPassword:false}})}).then(()=>cb('saved'),e=>cb(e.message||JSON.stringify(e)))`);
  if (!/own jump host/.test(loop)) throw new Error("loop not refused: " + loop);
  ok(`a jump-host loop is refused on save ("${loop}")`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

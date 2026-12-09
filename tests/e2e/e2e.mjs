// End-to-end smoke test: drives the real Siakap app through tauri-driver.
import { writeFileSync } from "node:fs";

async function skipTour(jsFn) {
  for (let i = 0; i < 25; i++) {
    const done = await jsFn("const b=document.querySelector('.tour-skip'); if(b){b.click(); return true;} return false;").catch(() => false);
    await js("window.__autosave ||= setInterval(()=>{const b=document.querySelector('[data-f=settings-save]'); if(b&&!b.disabled) b.click()}, 250)");
    if (done) return;
    await new Promise((r) => setTimeout(r, 200));
  }
}

const APP = process.argv[2];
const OUT = process.argv[3];
const FP = process.argv[4]; // expected host key fingerprint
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
  const b64 = await wd("GET", s("/screenshot"));
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(b64, "base64"));
}
async function el(css) {
  const v = await wd("POST", s("/element"), { using: "css selector", value: css });
  return Object.values(v)[0];
}
async function type(css, text) {
  const e = await el(css);
  await wd("POST", s(`/element/${e}/value`), { text });
}
const termText = () => js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows')||document.querySelector('.tab-content:not(.hidden) .xterm-rows');return p?p.innerText:''");
const typeTerm = (text) => type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea, .tab-content:not(.hidden) .xterm-helper-textarea", text);
const clickText = (sel, text) => js(`const e=[...document.querySelectorAll(arguments[0])].find(x=>x.textContent.trim()===arguments[1]); if(!e) return false; e.click(); return true;`, [sel, text]);
const results = [];
const ok = (m) => (results.push(`PASS ${m}`), console.log(`PASS ${m}`));

const caps = { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } };
const sess = await wd("POST", "/session", caps);
sid = sess.sessionId;
try {
  await wd("POST", s("/window/rect"), { width: 1280, height: 800 }).catch(() => {});
  // 1. First launch → create vault
  await waitFor("lock screen", () => js("return !document.getElementById('lock').classList.contains('hidden') && document.getElementById('lock-submit').textContent"));
  const btn = await js("return document.getElementById('lock-submit').textContent");
  if (btn !== "Create vault") throw new Error("expected first-launch create, got " + btn);
  await shot("01-create-vault");
  await type("#lock-pass", "correct horse battery");
  await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app visible", () => js("return !document.getElementById('app').classList.contains('hidden')"), 30000);
  await skipTour(js);
  ok("vault created on first launch");

  // 2. Local shell
  await js("document.getElementById('btn-new-local').click()");
  await waitFor("local prompt", async () => (await termText()).includes("$") || (await termText()).includes("#"));
  await typeTerm("echo local-$((40+2))\n");
  await waitFor("local echo", async () => (await termText()).includes("local-42"));
  ok("local shell tab works");

  // 3. Split pane
  await js("document.getElementById('btn-split-h').click()");
  await waitFor("empty pane", () => js("return !!document.querySelector('.tab-content:not(.hidden) .pane-slot')"));
  await js("const s=[...document.querySelectorAll('.tab-content:not(.hidden) .slot-body section')].find(x=>x.querySelector('h4').textContent==='New terminal on this PC'); s.querySelector('.slot-item').click()");
  await waitFor("split", () => js("return document.querySelectorAll('.tab-content:not(.hidden) .xterm').length===2"));
  ok("split pane opened");
  await shot("02-local-split");

  // 4. Paste protection
  await js(`const dt=new DataTransfer(); dt.setData('text/plain','echo one\\necho two'); const t=document.querySelector('.tab-content:not(.hidden) .pane.focused'); t.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));`);
  await waitFor("paste confirm", () => js("const h=document.querySelector('.modal h2');return h&&h.textContent.includes('Paste these lines')"));
  ok("multi-line paste asks for confirmation");
  await shot("03-paste-guard");
  await clickText(".modal button", "Cancel");

  // 5. SSH session with saved password
  await clickText(".toolbar button", "+ SSH");
  await waitFor("session editor", () => js("return !!document.querySelector('.modal')"));
  await js(`const f=(n)=>document.querySelector('.modal [data-f='+n+']');
    const set=(n,v)=>{const e=f(n); e.value=v; e.dispatchEvent(new Event('input'));};
    set('name','test box'); set('folder','Lab/Local'); set('host','127.0.0.1'); set('port','2222'); set('user','siakaptest');
    set('password','Test-pass-123'); f('auth').value='password';`);
  await clickText(".modal button", "Save");
  await waitFor("session saved", () => js("return !document.querySelector('.modal') && document.body.innerText.includes('test box')"));
  ok("SSH session saved into folder Lab/Local");
  const leak = await js("return JSON.stringify(document.body.innerHTML).includes('Test-pass-123')");
  if (leak) throw new Error("password visible in DOM");
  ok("saved password not present in the UI");

  await js(`[...document.querySelectorAll('.row.item')].find(r=>r.textContent.includes('test box')).querySelector('button[title^=Connect]').click()`);
  await waitFor("host key prompt", () => js("const h=document.querySelector('.modal h2');return h&&h.textContent==='First connection to this server'"));
  const shown = await js("return document.querySelector('.modal').innerText");
  if (!shown.includes(FP)) throw new Error("fingerprint mismatch in prompt: " + shown);
  ok("unknown host key prompt shows " + FP);
  await shot("04-hostkey");
  await clickText(".modal button", "Trust and connect");
  await waitFor("ssh prompt", async () => (await termText()).includes("siakaptest@"), 20000);
  await typeTerm("echo ssh-$((6*7)) && whoami\n");
  await waitFor("ssh echo", async () => (await termText()).includes("ssh-42"));
  ok("SSH shell works (password from vault)");

  // 6. Macro with {{input}} and @wait
  await js("document.querySelector('.rail button[data-panel=macros]').click()");
  await clickText(".toolbar button", "+ Macro");
  await waitFor("macro editor", () => js("return !!document.querySelector('.modal textarea')"));
  await js(`const i=[...document.querySelectorAll('.modal input')]; i[0].value='greet';
    const t=document.querySelector('.modal textarea'); t.value='# say hello\\necho start-{{input}}\\n# @wait 1500\\necho after-wait-{{input}}'; t.dispatchEvent(new Event('input'));`);
  await clickText(".modal button", "Save");
  await waitFor("macro saved", () => js("return !document.querySelector('.modal') && [...document.querySelectorAll('#panel-macros .row.item')].length===1"));
  await js("document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-helper-textarea').focus()");
  await js("document.querySelector('#panel-macros .row.item').click()");
  await waitFor("input form", () => js("return !!document.querySelector('.modal [data-input]')"));
  // safe mode rejects shell metacharacters
  await type(".modal [data-input]", "x;id");
  await clickText(".modal button", "Run");
  await waitFor("validation error", () => js("const e=document.querySelector('.modal .error');return e&&e.textContent.includes('Use letters')"));
  ok("safe-mode validation rejects 'x;id'");
  await js("const i=document.querySelector('.modal [data-input]'); i.value='abc'; i.dispatchEvent(new Event('input'))");
  await clickText(".modal button", "Run");
  await waitFor("macro running", () => js("return !document.getElementById('macro-bar').classList.contains('hidden')"));
  await shot("05-macro-running");
  await waitFor("first line", async () => (await termText()).includes("start-abc"));
  const early = (await termText()).includes("after-wait-abc");
  await waitFor("after wait", async () => (await termText()).includes("after-wait-abc"), 10000);
  if (early) throw new Error("@wait did not delay");
  ok("macro with {{input}} and @wait ran on the focused SSH pane");

  // 7. SFTP follows the SSH pane
  await js("document.querySelector('.rail button[data-panel=sftp]').click()");
  await waitFor("sftp list", () => js("const t=document.getElementById('panel-sftp').innerText;return t.includes('docs')&&t.includes('big.bin')"), 20000);
  ok("SFTP lists the remote home directory");
  await shot("06-sftp");
  await js("[...document.querySelectorAll('#panel-sftp .file-row')].find(r=>r.innerText.includes('docs')).dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))");
  await waitFor("sftp enter dir", () => js("return document.getElementById('panel-sftp').innerText.includes('readme.txt')"));
  ok("SFTP navigates into folders");

  // 8. Settings & known hosts
  await js("document.querySelector('.rail button[data-panel=settings]').click()");
  await waitFor("settings nav", () => js("return !!document.querySelector('.set-nav-item[data-target=security]')"));
  await js("document.querySelector('.set-nav-item[data-target=security]').click()");
  await waitFor("known hosts", () => js(`document.querySelectorAll('#panel-settings details').forEach(d=>d.open=true); return document.getElementById('panel-settings').innerText.includes(${JSON.stringify(FP)})`));
  ok("trusted key is listed under Known hosts");
  await shot("07-settings");

  // 9. Lock / unlock
  await js("document.getElementById('btn-lock').click()");
  await waitFor("locked", () => js("return document.getElementById('app').classList.contains('hidden') && document.getElementById('lock-submit').textContent==='Unlock'"));
  await type("#lock-pass", "wrong password");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("wrong pw", () => js("return document.getElementById('lock-error').textContent.includes('Wrong master password')"));
  ok("wrong master password rejected");
  await js("document.getElementById('lock-pass').value=''");
  await type("#lock-pass", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("unlocked", () => js("return !document.getElementById('app').classList.contains('hidden')"), 30000);
  ok("manual lock and unlock");
  await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  await sleep(500);
  await shot("08-final");
} catch (e) {
  await shot('zz-failure').catch(()=>{});
  console.log('TERM:', await termText().catch(()=>''));
  throw e;
} finally {
  writeFileSync(`${OUT}/results.txt`, results.join("\n") + "\n");
  await wd("DELETE", s("")).catch(() => {});
}

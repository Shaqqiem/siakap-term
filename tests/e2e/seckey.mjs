// Security key chooser against a fake usbipd.
const [APP] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const btn = (label) => `[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent===${JSON.stringify(label)})`;
const modalText = () => js("const m=document.querySelector('.modal'); return m? m.innerText : ''");
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("const b=document.querySelector('.tour-skip'); if(b) b.click();");

  // 1. Chooser lists Yubico keys only, usual key first, nothing pre-selected.
  await js("document.getElementById('btn-security-key').click()");
  await waitFor("chooser", () => js("return document.querySelectorAll('.key-row').length"));
  const rows = await js("return [...document.querySelectorAll('.key-row')].map(r=>r.innerText.replace(/\\s+/g,' '))");
  if (rows.length !== 2 || !rows[0].includes("1-3") || !rows[0].includes("usual key") || !rows[1].includes("Not shared")) throw new Error(JSON.stringify(rows));
  if (!(await js(`return document.querySelectorAll('.key-row input:checked').length===0 && ${btn("Attach to WSL")}.disabled && ${btn("Detach")}.disabled`))) throw new Error("something pre-selected");
  ok("chooser lists keys only, usual key first, none pre-selected");

  // 2. Attach the usual key: verified on its new BUSID.
  await js("document.querySelectorAll('.key-row input')[0].click()");
  if (!(await js(`return !${btn("Attach to WSL")}.disabled && ${btn("Detach")}.disabled`))) throw new Error("buttons not synced");
  await js(`${btn("Attach to WSL")}.click()`);
  const t0 = Date.now();
  const t = await waitFor("toast", () => js("return [...document.querySelectorAll('.toast')].map(t=>t.innerText).find(x=>x.includes('Ready for WSL USB access'))"));
  console.log("  attach confirmed in", Date.now() - t0, "ms");
  if (!t.includes("Security key - attached") || !t.includes("1-7")) throw new Error(t);
  ok("attach runs and is verified by identity on the new BUSID: " + t);

  // 3. Not-shared key: explains bind, no elevation.
  await waitFor("idle", () => js("return !document.getElementById('btn-security-key').classList.contains('busy')"));
  await js("document.getElementById('btn-security-key').click()");
  await waitFor("chooser2", () => js("return document.querySelectorAll('.key-row').length"));
  const r2 = await js("return [...document.querySelectorAll('.key-row')].map(r=>r.innerText.replace(/\\s+/g,' '))");
  if (!r2[0].includes("1-7") || !r2[0].includes("Attached")) throw new Error(JSON.stringify(r2));
  await js("document.querySelectorAll('.key-row input')[1].click()");
  await js(`${btn("Attach to WSL")}.click()`);
  const m = await waitFor("bind msg", async () => { const x = await modalText(); return x.includes("usbipd bind --busid 2-1") ? x : null; });
  if (!m.includes("administrator") || !(await js(`return !!${btn("Share now")} && !!${btn("Cancel")}`))) throw new Error(m);
  await js(`${btn("Share now")}.click()`);
  // Off Windows there is no administrator prompt: the backend refuses, nothing runs.
  const m2 = await waitFor("share answer", async () => { const x = await modalText(); return x.includes("needs Windows") ? x : null; });
  await js(`${btn("OK")}.click()`);
  ok("an unshared key offers Share now; off Windows it is refused: " + m2.replace(/\s+/g, " ").trim());

  // 4. Detach the attached key.
  await waitFor("idle2", () => js("return !document.getElementById('btn-security-key').classList.contains('busy') && !document.querySelector('.modal')"));
  await js("document.getElementById('btn-security-key').click()");
  await waitFor("chooser3", () => js("return document.querySelectorAll('.key-row').length"));
  await js("document.querySelectorAll('.key-row input')[0].click()");
  await js(`${btn("Detach")}.click()`);
  await waitFor("detach toast", () => js("return [...document.querySelectorAll('.toast')].some(t=>t.innerText.includes('Security key - detached'))"));
  ok("detach gives the key back to Windows");

  // 5. A stale selection (key moved since the list was read) acts on nothing.
  const stale = await post(`/session/${sid}/execute/async`, { script: `const cb=arguments[arguments.length-1]; window.__TAURI_INTERNALS__.invoke("security_key_action", {action:"detach", device:{busId:"1-7", instanceId:"USB\\\\VID_1050&PID_0407\\\\5&2A3B&0&3", persistedGuid:"0b8e1d7a-1111-2222-3333-444455556666"}}).then(v=>cb({ok:v}),e=>cb({err:e}))`, args: [] });
  if (!stale.err || !stale.err.message.includes("No other device was chosen")) throw new Error(JSON.stringify(stale));
  ok("a stale selection is refused");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

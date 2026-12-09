// Split makes empty panes with a picker; open sessions can be moved in, and
// opening a session while a tab has an empty pane fills it.
const [APP, OUT] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const shot = async (n) => { const v = (await (await fetch(`${D}/session/${sid}/screenshot`)).json()).value; (await import("node:fs")).writeFileSync(`${OUT}/${n}.png`, Buffer.from(v, "base64")); };
const cur = () => js("const t=document.querySelector('.tab-content:not(.hidden)'); return {terms:t.querySelectorAll('.xterm').length, slots:t.querySelectorAll('.pane-slot').length, tabs:document.querySelectorAll('#tabs .tab').length}");
const clickItem = (label) => js(`const b=[...document.querySelectorAll('.tab-content:not(.hidden) .slot-item')].find(x=>x.querySelector('.name').textContent===${JSON.stringify(label)}); if(!b) return false; b.click(); return true`);
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("startup tab", async () => (await cur()).terms === 1);
  // A second tab, renamed so we can find it.
  await js("document.getElementById('btn-new-local').click()");
  await waitFor("2 tabs", async () => (await cur()).tabs === 2);
  await sleep(800);
  await js("document.querySelectorAll('#tabs .tab')[0].click()");
  await sleep(300);

  // 1. Split: an empty pane with a picker, not a new session.
  await js("document.getElementById('btn-split-h').click()");
  await waitFor("slot", async () => { const c = await cur(); return c.terms === 1 && c.slots === 1; });
  const picker = (await js("return document.querySelector('.pane-slot').textContent")).toLowerCase();
  if (!picker.includes("move an open session here") || !picker.includes("new terminal on this pc") || !picker.includes("saved session")) throw new Error(picker);
  await js("document.getElementById('btn-split-h').click()"); await sleep(300);
  if ((await cur()).slots !== 1) throw new Error("split twice");
  ok("split adds an empty pane with a picker (move an open session, new terminal, saved session)");
  await shot("slot-picker");

  // 2. Move the other tab's session into it: that tab disappears.
  const moved = await js("const b=document.querySelector('.tab-content:not(.hidden) .slot-body section .slot-item'); b.click(); return true");
  await waitFor("moved", async () => { const c = await cur(); return c.terms === 2 && c.slots === 0 && c.tabs === 1; });
  ok("moving an open session into the split pane takes it out of its old tab");

  // 3. Grid with 3 empty panes; fill one from the picker, one from the Sessions panel.
  await js("document.querySelectorAll('.tab-content:not(.hidden) .pane .pane-close')[1].click()");
  await waitFor("1 pane", async () => (await cur()).terms === 1);
  await js("document.getElementById('btn-grid').click()");
  await waitFor("grid", async () => { const c = await cur(); return c.terms === 1 && c.slots === 3; });
  const shell = await js("return document.querySelector('.tab-content:not(.hidden) .slot-body section:nth-of-type(1) .slot-item .name')?.textContent");
  await js("const s=[...document.querySelectorAll('.tab-content:not(.hidden) .slot-body section')].find(x=>x.querySelector('h4').textContent==='New terminal on this PC'); s.querySelector('.slot-item').click()");
  await waitFor("filled 1", async () => { const c = await cur(); return c.terms === 2 && c.slots === 2; });
  ok("a picker entry opens a new terminal in that pane");
  // Save a local session from the Sessions panel and connect it: fills an empty pane, no new tab.
  await js("[...document.querySelectorAll('#panel-sessions .toolbar button')].find(b=>b.textContent==='+ Local').click()");
  await waitFor("editor", () => js("return !!document.querySelector('.modal [data-f=name]')"));
  await type(".modal [data-f=name]", "My box");
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Save and connect').click()");
  await waitFor("filled 2", async () => { const c = await cur(); return c.terms === 3 && c.slots === 1 && c.tabs === 1; });
  ok("opening a saved session while the tab has an empty pane fills it instead of opening a new tab");
  // Picker lists saved sessions too.
  if (!(await js("return document.querySelector('.tab-content:not(.hidden) .pane-slot').innerText.includes('My box')"))) throw new Error("saved session not in picker");
  await js("document.querySelector('.tab-content:not(.hidden) .pane-slot .pane-close').click()");
  await waitFor("slot closed", async () => { const c = await cur(); return c.terms === 3 && c.slots === 0; });
  ok("an empty pane can be closed with its x");
  // 4. With no empty pane, opening a session makes a new tab as before.
  await js("document.getElementById('btn-new-local').click()");
  await waitFor("new tab", async () => (await cur()).tabs === 2);
  ok("without an empty pane, + still opens a new tab");

  // 5. SSH into an empty pane: SFTP follows it.
  await js("document.getElementById('btn-split-v').click()");
  await waitFor("slot2", async () => (await cur()).slots === 1);
  await js("[...document.querySelectorAll('#panel-sessions .toolbar button')].find(b=>b.textContent==='+ SSH').click()");
  await waitFor("ssh editor", () => js("return !!document.querySelector('.modal [data-f=host]')"));
  await js(`const f=(n)=>document.querySelector('.modal [data-f='+n+']'); const set=(n,v)=>{const e=f(n); e.value=v; e.dispatchEvent(new Event('input'));};
    set('name','lab'); set('host','127.0.0.1'); set('port','2222'); set('user','siakaptest'); set('password','Test-pass-123'); f('auth').value='password';`);
  await js("[...document.querySelectorAll('.modal-actions button')].find(b=>b.textContent==='Save and connect').click()");
  await waitFor("host key", () => js("return document.querySelector('.modal h2')?.textContent==='First connection to this server'"));
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Trust and connect').click()");
  await waitFor("ssh in slot", async () => { const c = await cur(); return c.slots === 0 && c.terms === 2 && c.tabs === 2; });
  await js("document.querySelector('.rail button[data-panel=sftp]').click()");
  await waitFor("ssh prompt", () => js("return /siakaptest@[^\\n]*\\$/.test(document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows').innerText)"));
  await waitFor("sftp", () => js("return document.getElementById('panel-sftp').innerText.includes('docs')"), 20000);
  ok("an SSH session opened in an empty pane works, and SFTP follows it");
  await shot("ssh-in-slot");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

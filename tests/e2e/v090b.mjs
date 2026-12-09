// SFTP folder upload / download / recursive delete.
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
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.tour-skip')?.click()");
  const r = await ajs(`const cb=arguments[0]; window.__TAURI_INTERNALS__.invoke('session_save',{input:{session:{id:'',name:'files box',folder:'',kind:'ssh',host:'127.0.0.1',port:2222,user:'siakaptest',auth:'password',keyPath:'',shell:'',postConnectMacro:null,serial:{port:'',baud:9600,dataBits:8,parity:'none',stopBits:1,flow:'none'},startupScript:'',startupEnabled:false,startupDir:''},password:'Test-pass-123',clearPassword:false}}).then(()=>cb('ok'),e=>cb(JSON.stringify(e)))`);
  if (r !== "ok") throw new Error(r);
  await js("location.reload()"); await sleep(2500);
  if (await js("return !document.getElementById('lock').classList.contains('hidden')")) { await type("#lock-pass", "correct horse battery"); await js("document.getElementById('lock-submit').click()"); }
  await waitFor("app2", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500); await js("document.querySelector('.splash')?.click(); document.querySelector('.tour-skip')?.click()");
  await js("document.querySelector('.rail button[data-panel=sessions]').click()");
  await waitFor("row", () => js("return [...document.querySelectorAll('.row.item')].some(r=>r.textContent.includes('files box'))"));
  await js(`[...document.querySelectorAll('.row.item')].find(r=>r.textContent.includes('files box')).querySelector('button[title^=Connect]').click()`);
  await waitFor("trust", () => js("return [...document.querySelectorAll('.modal h2')].some(h=>h.textContent.includes('First connection'))"));
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Trust and connect').click()");
  await waitFor("connected", () => js("return document.querySelector('.tab.active .dot.connected')"), 30000);
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "rm -rf ~/proj; cd ~\n");
  await sleep(800);
  await js("document.querySelector('.rail button[data-panel=sftp]').click()");
  await waitFor("list", () => js("return [...document.querySelectorAll('#panel-sftp .file-row .name')].some(n=>n.textContent==='big.bin')"), 20000);
  const names = () => js("return [...document.querySelectorAll('#panel-sftp .file-row .name')].map(n=>n.textContent)");

  // Upload a folder through the menu.
  await js("document.querySelector('#panel-sftp button[title^=\"Upload files or\"]').click()");
  await waitFor("menu", () => js("return [...document.querySelectorAll('.menu-item')].some(b=>b.textContent==='Upload a folder...')"));
  await shot("sftp-upload-menu");
  await js("[...document.querySelectorAll('.menu-item')].find(b=>b.textContent==='Upload a folder...').click()");
  await waitFor("uploaded", async () => (await names()).includes("proj"), 30000);
  await waitFor("toast", () => js("return [...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' ')"), 10000);
  const t1 = await js("return [...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | ')");
  if (!/Skipped 1/.test(t1) || !/etc-link/.test(t1)) throw new Error("skip toast: " + t1);
  ok(`folder upload via the menu ("proj" appears; the symlink was skipped and said so: "${t1.slice(0, 90)}...")`);

  // Uploading it again asks to merge.
  await js("document.querySelector('#panel-sftp button[title^=\"Upload files or\"]').click()");
  await sleep(200);
  await js("[...document.querySelectorAll('.menu-item')].find(b=>b.textContent==='Upload a folder...').click()");
  await waitFor("merge ask", () => js("return [...document.querySelectorAll('.modal h2')].some(h=>h.textContent==='Folder already on the server')"));
  await shot("sftp-merge");
  await js("document.querySelectorAll('.toast').forEach(t=>t.remove()); [...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Merge').click()");
  await waitFor("merged", () => js("return [...document.querySelectorAll('.toast')].some(t=>/Uploaded proj|proj:/.test(t.textContent))"), 20000);
  const errs = await js("return [...document.querySelectorAll('.toast.error')].map(t=>t.textContent).join(' | ')");
  if (errs) throw new Error("error toast after merge: " + errs);
  ok("uploading an existing folder asks first; Merge then uploads it again with no error");

  // Server side check.
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "clear; find proj | sort | tr '\\n' ' '; echo; sha256sum proj/src/deep/blob.bin\n");
  await waitFor("find", async () => /proj\/src\/deep\/blob\.bin/.test(await rows()));
  await sleep(500);
  const tree = await rows();
  if (/etc-link/.test(tree)) throw new Error("symlink uploaded");
  const want = process.env.BLOB_SHA;
  if (!tree.includes(want)) throw new Error("hash mismatch\n" + tree);
  ok("server has proj/readme.txt and proj/src/deep/blob.bin, byte-identical (SHA-256 matches), no link");

  // Download the folder (right-click menu).
  await js("const r=[...document.querySelectorAll('#panel-sftp .file-row')].find(r=>r.querySelector('.name')?.textContent==='proj'); r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:200,clientY:300}))");
  await waitFor("ctx", () => js("return [...document.querySelectorAll('.menu-item')].some(b=>b.textContent==='Download folder...')"));
  await shot("sftp-context");
  await js("[...document.querySelectorAll('.menu-item')].find(b=>b.textContent==='Download folder...').click()");
  await waitFor("downloaded toast", () => js("return [...document.querySelectorAll('.toast')].some(t=>/Downloaded proj: 2 files/.test(t.textContent))"), 30000);
  ok("folder download via right-click: 'Downloaded proj: 2 files'");

  // Delete the whole folder.
  await js("const r=[...document.querySelectorAll('#panel-sftp .file-row')].find(r=>r.querySelector('.name')?.textContent==='proj'); r.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:200,clientY:300}))");
  await sleep(200);
  await js("[...document.querySelectorAll('.menu-item')].find(b=>b.textContent==='Delete folder...').click()");
  await waitFor("confirm", () => js("return [...document.querySelectorAll('.modal')].some(m=>/everything inside it/.test(m.textContent))"));
  await shot("sftp-delete-confirm");
  await js("[...document.querySelectorAll('.modal button')].find(b=>b.textContent==='Delete folder').click()");
  await waitFor("gone", async () => !(await names()).includes("proj"), 20000);
  const t3 = await js("return [...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | ')");
  ok(`non-empty folder deleted ("${(t3.match(/Deleted proj[^|]*/) || [""])[0].trim()}")`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

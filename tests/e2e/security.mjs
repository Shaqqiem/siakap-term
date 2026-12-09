// Security behaviour of the real app: what a compromised web view can't do.
const [APP] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const invoke = (cmd, args) => post(`/session/${sid}/execute/async`, { script: `const cb=arguments[arguments.length-1]; window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then(v=>cb({ok:v}),e=>cb({err:e}))`, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const expectErr = (r, what) => { if (!r.err) throw new Error(what + " should have failed: " + JSON.stringify(r)); return r.err.message ?? JSON.stringify(r.err); };
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  // Weak master passwords are refused by the backend too.
  const weak = await invoke("vault_create", { password: "short" });
  expectErr(weak, "8-char password");
  const weak2 = await invoke("vault_create", { password: "Password1234" });
  expectErr(weak2, "common password");
  ok("weak master passwords are refused by the backend");
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("const b=document.querySelector('.tour-skip'); if(b) b.click();");

  // 1. No navigation away from the app, no new windows.
  const before = await js("return location.href");
  await js("try{ location.href='https://example.com/'; }catch(e){}");
  await sleep(1500);
  const after = await js("return location.href");
  if (after !== before) throw new Error("navigated to " + after);
  const w = await js("return window.open('https://example.com/')");
  if (w !== null) throw new Error("window.open returned a window");
  ok("the web view can't navigate to or open a website");

  // 2. File commands only accept paths the user picked.
  const exp = await invoke("backup_export_file", { path: "/tmp/stolen.json", scope: "all" });
  if (!expectErr(exp, "export to unpicked path").includes("file dialog")) throw new Error("wrong error");
  const imp = await invoke("backup_import_file", { path: "/etc/passwd" });
  expectErr(imp, "import from unpicked path");
  const up = await invoke("sftp_upload", { id: 1, transferId: 1, local: "/etc/passwd", remoteDir: "/tmp", overwrite: true, progress: null });
  expectErr(up, "upload unpicked file");
  ok("export, import and upload refuse paths the user didn't pick");

  // 3. Host keys can only be trusted after a server presented them.
  const fakeKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl";
  const fp = "SHA256:" + "x".repeat(43);
  const t = await invoke("trust_host_key", { host: "bank.example", port: 22, fingerprint: fp, publicKey: fakeKey });
  expectErr(t, "planting a host key");
  ok("a host key can't be planted without a real connection");

  // 4. Locked means locked, and the UI forgets vault data.
  await waitFor("sidebar", () => js("return document.getElementById('panel-sessions').children.length>0"));
  const tid = await js("return 1");
  await js("document.getElementById('btn-lock').click()");
  await waitFor("locked", () => js("return document.getElementById('lock-submit').textContent==='Unlock'"));
  const w2 = await invoke("term_write", { id: tid, data: "echo pwned\r" });
  expectErr(w2, "typing while locked");
  const sh = await invoke("shells_list", {});
  expectErr(sh, "listing shells while locked");
  const ses = await invoke("sessions_list", {});
  expectErr(ses, "listing sessions while locked");
  const wiped = await js("return document.getElementById('panel-sessions').children.length===0 && document.getElementById('panel-macros').children.length===0 && (!document.getElementById('panel-settings') || document.getElementById('panel-settings').children.length===0) && !document.querySelector('#tabs .page-tab')");
  if (!wiped) throw new Error("panels still hold vault data while locked");
  ok("while locked, commands are refused and the panels are wiped");

  // 5. Unlock again works and restores the lists.
  await type("#lock-pass", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("unlocked", () => js("return !document.getElementById('app').classList.contains('hidden') && document.getElementById('panel-sessions').children.length>0"));
  ok("unlocking restores everything");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

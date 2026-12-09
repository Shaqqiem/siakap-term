// A new terminal starts at the pane's real size (not 80x24), and splits too.
const [APP] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(200); } };
const ok = (m) => console.log("PASS " + m);
const rows = () => js("return document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows').innerText");
// Expected size from the rendered grid: number of rows, and columns from the screen width / one cell.
const expected = () => js("const p=document.querySelector('.tab-content:not(.hidden) .pane.focused'); const r=p.querySelector('.xterm-rows'); const n=r.children.length; const m=p.querySelector('.xterm-char-measure-element'); const cw=m.getBoundingClientRect().width/m.textContent.length; const w=p.querySelector('.xterm-screen').getBoundingClientRect().width; return [Math.round(w/cw), n]");
const sttySize = async (tag) => {
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", `echo ${tag}=$(stty size)\n`);
  const t = await waitFor("stty " + tag, async () => (await rows()).match(new RegExp(`${tag}=(\\d+) (\\d+)`)));
  return [Number(t[2]), Number(t[1])];
};
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(2500);
  await js("document.querySelector('.tour-skip')?.click()");
  await sleep(500);
  const [c1, r1] = await sttySize("A");
  const [ec, er] = await expected();
  if (c1 === 80 && r1 === 24) throw new Error("shell still thinks 80x24");
  if (Math.abs(c1 - ec) > 1 || Math.abs(r1 - er) > 0) throw new Error(`shell ${c1}x${r1}, pane ${ec}x${er}`);
  ok(`startup terminal gets the pane's size: ${c1}x${r1}`);
  await js("document.getElementById('btn-new-local').click()");
  await sleep(2000);
  const [c2, r2] = await sttySize("B");
  const [ec2, er2] = await expected();
  if (Math.abs(c2 - ec2) > 1 || r2 !== er2) throw new Error(`new tab ${c2}x${r2}, pane ${ec2}x${er2}`);
  ok(`new tab gets the pane's size: ${c2}x${r2}`);
  await js("document.getElementById('btn-split-h').click()");
  await sleep(2000);
  const [c3, r3] = await sttySize("C");
  const [ec3, er3] = await expected();
  if (Math.abs(c3 - ec3) > 1 || r3 !== er3) throw new Error(`split ${c3}x${r3}, pane ${ec3}x${er3}`);
  ok(`split pane gets its own size: ${c3}x${r3}`);
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

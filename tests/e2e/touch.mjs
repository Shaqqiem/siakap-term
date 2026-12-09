// Touchscreen: swipe scrolls the terminal, flick has momentum, pinch zooms, tap focuses.
const [APP] = process.argv.slice(2);
const D = "http://127.0.0.1:4444";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, b) => { const j = await (await fetch(D + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(); if (j.value?.error) throw new Error(j.value.message); return j.value; };
const sid = (await post("/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
const js = (script) => post(`/session/${sid}/execute/sync`, { script, args: [] });
const ajs = (script) => post(`/session/${sid}/execute/async`, { script, args: [] });
const type = async (css, text) => { const e = Object.values(await post(`/session/${sid}/element`, { using: "css selector", value: css }))[0]; await post(`/session/${sid}/element/${e}/value`, { text }); };
const waitFor = async (d, fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() - t > ms) throw new Error("timeout " + d); await sleep(150); } };
const ok = (m) => console.log("PASS " + m);
const rows = () => js("return document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows').innerText");
// Synthesised touch gesture on the terminal: points = list of [ [x,y], ... ] per step for each finger.
const gesture = (steps, stepMs = 16) => ajs(`const cb=arguments[0]; (async()=>{
  const el=document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-screen'); const r=el.getBoundingClientRect();
  const steps=${JSON.stringify(steps)};
  const fire=(type,pts)=>pts.forEach((p,i)=>el.dispatchEvent(new PointerEvent(type,{pointerId:100+i,pointerType:'touch',isPrimary:i===0,clientX:r.left+p[0],clientY:r.top+p[1],bubbles:true,cancelable:true})));
  fire('pointerdown',steps[0]);
  for(let i=1;i<steps.length;i++){ await new Promise(r=>setTimeout(r,${stepMs})); fire('pointermove',steps[i]); }
  fire('pointerup',steps[steps.length-1]);
  cb(true);
})().catch(e=>cb('ERR '+e))`);
try {
  await waitFor("lock", () => js("return document.getElementById('lock-submit').textContent==='Create vault'"));
  await type("#lock-pass", "correct horse battery"); await type("#lock-pass2", "correct horse battery");
  await js("document.getElementById('lock-submit').click()");
  await waitFor("app", () => js("return !document.getElementById('app').classList.contains('hidden')"));
  await sleep(1500);
  await js("document.querySelector('.tour-skip')?.click()");
  await waitFor("prompt", async () => (await rows()).includes("$"));
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "seq 1 400\n");
  await waitFor("seq", async () => (await rows()).includes("400"));
  await sleep(500);
  const bottom = await rows();
  // Slow swipe down by 300 px: content moves down = scroll back.
  const swipe = Array.from({ length: 16 }, (_, i) => [[200, 100 + i * 20]]);
  const g = await gesture(swipe, 40); // slow: no flick
  if (g !== true) throw new Error(String(g));
  await sleep(400);
  const after = await rows();
  if (after === bottom || after.includes("400\n")) throw new Error("did not scroll:\n" + after.slice(-200));
  const firstAfter = Number((after.match(/^\d+$/m) || ["0"])[0]);
  ok(`a one-finger swipe scrolls the terminal back (now showing from line ${firstAfter})`);
  // Flick: fast swipe, then it keeps going.
  const before = Number(((await rows()).match(/^\d+$/m) || ["0"])[0]);
  await gesture(Array.from({ length: 6 }, (_, i) => [[200, 100 + i * 30]]), 8);
  const justAfter = Number(((await rows()).match(/^\d+$/m) || ["0"])[0]);
  await sleep(900);
  const later = Number(((await rows()).match(/^\d+$/m) || ["0"])[0]);
  if (!(later < justAfter && justAfter <= before)) throw new Error(`no momentum: ${before} -> ${justAfter} -> ${later}`);
  ok(`a quick flick keeps scrolling after the finger lifts (${before} -> ${justAfter} -> ${later})`);
  // Swipe up returns to the bottom.
  for (let k = 0; k < 4; k++) {
    await gesture(Array.from({ length: 30 }, (_, i) => [[200, 700 - i * 25]]), 30);
    await sleep(300);
  }
  await sleep(1200);
  await waitFor("bottom again", async () => (await rows()).includes("400"), 5000);
  ok("swiping up scrolls back down");
  // Full-screen program (less): swiping up moves through the file.
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "seq 1 2000 | less\n");
  await waitFor("less", async () => /^1$/m.test(await rows()) && (await rows()).includes(":"));
  const lessTop = Number(((await rows()).match(/^\d+$/m) || ["0"])[0]);
  await gesture(Array.from({ length: 16 }, (_, i) => [[200, 500 - i * 20]]), 40);
  await sleep(800);
  const lessAfter = Number(((await rows()).match(/^\d+$/m) || ["0"])[0]);
  if (!(lessAfter > lessTop)) throw new Error(`less didn't scroll: ${lessTop} -> ${lessAfter}`);
  await type(".tab-content:not(.hidden) .pane.focused .xterm-helper-textarea", "q");
  ok(`swiping works inside full-screen programs too (less: line ${lessTop} -> ${lessAfter})`);
  await sleep(500);
  // Pinch out: bigger text.
  const fs0 = await js("return parseFloat(getComputedStyle(document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows')).fontSize)");
  await gesture(Array.from({ length: 10 }, (_, i) => [[300 - i * 10, 300], [400 + i * 10, 300]]), 20);
  await sleep(300);
  const fs1 = await js("return parseFloat(getComputedStyle(document.querySelector('.tab-content:not(.hidden) .pane.focused .xterm-rows')).fontSize)");
  if (!(fs1 > fs0)) throw new Error(`pinch: ${fs0} -> ${fs1}`);
  ok(`pinching out makes the text bigger (${fs0}px -> ${fs1}px)`);
  // Tap focuses the terminal.
  await js("document.activeElement.blur()");
  await gesture([[[250, 250]]]);
  await sleep(200);
  if (!(await js("return document.activeElement?.classList.contains('xterm-helper-textarea')"))) throw new Error("tap didn't focus");
  ok("a tap focuses the terminal (on-screen keyboard)");
} finally {
  await fetch(`${D}/session/${sid}`, { method: "DELETE" });
}

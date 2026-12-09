// @name        Disk monitor
// @version     1.0
// @author      Test
// @description Shows free disk space, refreshed every 2 seconds
const panel = siakap.panel({ label: "Disk", icon: "terminal", title: "Disk monitor" });
const pre = document.createElement("pre");
panel.append(pre);
let n = 0;
async function tick() {
  const r = await siakap.run("echo tick-$((1+1)); df -h / | tail -1");
  pre.textContent = `#${++n} ok=${r.ok}\n${r.stdout}${r.stderr}`;
}
tick(); setInterval(tick, 2000);

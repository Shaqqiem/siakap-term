// @name        AllProxy
// @version     1.1
// @author      Siakap tests
// @description Live AllProxy status: a dot on its rail button, a summary when you hover, and the current status, history and logs when you click.

(() => {
  const PORT = 8081;
  const UNIT = "allproxy.service";
  const SHELL = undefined; // undefined = your first WSL distro; or e.g. "wsl:Ubuntu"
  const EVERY_MS = 10000; // background check; every 5 s while the panel is open
  const KEEP = 200; // history entries kept
  const STORE = "siakap.plugin.allproxy.history";

  // One background command per check; markers split its output into parts.
  const CHECK = [
    `st=$(systemctl --user is-active ${UNIT} 2>/dev/null); echo "@@state \${st:-unknown}"`,
    `echo "@@since"; systemctl --user show ${UNIT} -p ActiveEnterTimestamp --value 2>/dev/null`,
    `echo "@@listen"; ss -H -ltnp "sport = :${PORT}" 2>/dev/null`,
    `if curl --noproxy '*' -fsS --max-time 2 -o /dev/null http://127.0.0.1:${PORT}/pac 2>/dev/null; then echo "@@pac ok"; else echo "@@pac fail"; fi`,
  ].join("\n");
  const LOGS = `journalctl --user --unit=${UNIT} --lines=15 --no-pager --output=short-iso 2>&1`;

  const el = (tag, style, text) => {
    const e = document.createElement(tag);
    if (style) e.style.cssText = style;
    if (text != null) e.textContent = text;
    return e;
  };
  const colour = (level) => ({ ok: "var(--ok)", warn: "var(--warn)", bad: "var(--err)" })[level] ?? "var(--muted)";
  const time = (t) => new Date(t).toLocaleTimeString();

  // ---------------------------------------------------------------- panel
  const panel = siakap.panel({ label: "Proxy", icon: "shield", title: "AllProxy" });
  panel.style.cssText = "display:flex;flex-direction:column;gap:12px;font-size:13px";
  const railBtn = document.querySelector(`.rail button[aria-controls="${panel.id}"]`);
  const badge = el("span", "position:absolute;top:6px;right:10px;width:9px;height:9px;border-radius:50%;background:var(--muted);box-shadow:0 0 0 2px var(--bg)");
  if (railBtn) {
    railBtn.style.position = "relative";
    railBtn.append(badge);
  }

  const head = el("div", "display:flex;align-items:center;gap:8px");
  const dot = el("span", "width:10px;height:10px;border-radius:50%;background:var(--muted);flex:none");
  const state = el("strong", "font-size:14px", "AllProxy: checking…");
  head.append(dot, state);

  const rows = el("div", "display:grid;grid-template-columns:auto 1fr;gap:4px 12px");
  const row = (label) => {
    const v = el("span", "font-family:var(--mono);overflow-wrap:anywhere", "…");
    rows.append(el("span", "color:var(--muted)", label), v);
    return v;
  };
  const vService = row("Service");
  const vSince = row("Up since");
  const vListen = row(`Port ${PORT}`);
  const vPac = row("PAC");
  const vChecked = row("Checked");

  const buttons = el("div", "display:flex;gap:8px");
  const refreshBtn = el("button", "", "Refresh");
  const restartBtn = el("button", "", "Restart");
  const clearBtn = el("button", "", "Clear history");
  buttons.append(refreshBtn, restartBtn, clearBtn);

  const section = (text) => el("div", "color:var(--muted);margin-top:4px", text);
  const history = el("ol", "list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;max-height:30vh;overflow:auto;font-family:var(--mono);font-size:11px");
  const logs = el("pre", "margin:0;padding:8px;border:1px solid var(--line);border-radius:6px;background:var(--term-bg);font-family:var(--mono);font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:35vh;overflow:auto", "");

  panel.append(head, rows, buttons, section("History (changes only)"), history, section("Recent logs"), logs);

  // ---------------------------------------------------------------- history
  let entries = [];
  try {
    entries = JSON.parse(localStorage.getItem(STORE) ?? "[]").slice(-KEEP);
  } catch {
    entries = [];
  }
  const save = () => {
    try {
      localStorage.setItem(STORE, JSON.stringify(entries.slice(-KEEP)));
    } catch {
      /* storage unavailable */
    }
  };
  const drawHistory = () => {
    history.replaceChildren(
      ...(entries.length
        ? [...entries].reverse().map((e) => {
            const li = el("li", "display:flex;flex-direction:column;padding:4px 0;border-bottom:1px solid var(--line)");
            li.append(el("span", "color:var(--muted);flex:none", new Date(e.t).toLocaleString()), el("span", `color:${colour(e.level)}`, e.text));
            return li;
          })
        : [el("li", "color:var(--muted)", "No changes yet.")]),
    );
  };
  const note = (level, text) => {
    entries.push({ t: Date.now(), level, text });
    if (entries.length > KEEP) entries = entries.slice(-KEEP);
    save();
    drawHistory();
  };
  drawHistory();

  // ---------------------------------------------------------------- checks
  let last = null; // the previous summary, to record only changes
  let busy = false;

  const show = (s) => {
    const c = colour(s.level);
    dot.style.background = badge.style.background = c;
    state.textContent = `AllProxy: ${s.headline}`;
    const set = (node, text, level) => ((node.textContent = text), (node.style.color = colour(level)));
    set(vService, s.service, s.service === "active" ? "ok" : s.service === "unknown" ? "warn" : "bad");
    set(vSince, s.since || "-", undefined);
    set(vListen, s.listening ? "listening" : "nothing listening", s.listening ? "ok" : "bad");
    set(vPac, s.pac ? "responding" : "not responding", s.pac ? "ok" : "bad");
    vChecked.textContent = time(s.t);
    // The hover summary.
    if (railBtn) {
      const brief = `AllProxy: ${s.headline}\nService ${s.service} · port ${PORT} ${s.listening ? "listening" : "closed"} · PAC ${s.pac ? "ok" : "down"}\nChecked ${time(s.t)}. Click for history and logs.`;
      railBtn.title = brief;
      railBtn.setAttribute("aria-label", brief.replaceAll("\n", ". "));
    }
  };

  async function check({ withLogs = false } = {}) {
    if (busy) return;
    busy = true;
    try {
      const r = await siakap.run(CHECK, { shell: SHELL, timeoutSecs: 15 });
      const part = (name) => (r.stdout.split(`@@${name}`)[1] ?? "").split("\n@@")[0].trim();
      const service = part("state") || "unknown";
      const listening = !!part("listen");
      const pac = part("pac") === "ok";
      const allOk = service === "active" && listening && pac;
      const level = allOk ? "ok" : service === "active" || listening ? "warn" : "bad";
      const headline = allOk ? "Working" : service === "active" ? "Running, with problems" : listening ? "Port open, service not active" : "Not running";
      const s = { t: Date.now(), service, since: part("since"), listening, pac, level, headline };
      show(s);
      const key = `${service}|${listening}|${pac}`;
      if (last !== key) {
        note(level, `${headline} (service ${service}, port ${listening ? "listening" : "closed"}, PAC ${pac ? "ok" : "down"})`);
        if (last !== null && level === "bad") siakap.toast("AllProxy stopped working.", "error");
        if (last !== null && level === "ok") siakap.toast("AllProxy is working again.", "ok");
        last = key;
      }
      if (withLogs) {
        const l = await siakap.run(LOGS, { shell: SHELL, timeoutSecs: 15 });
        logs.textContent = l.stdout.trim() || l.stderr.trim() || "(no logs)";
      }
    } catch (e) {
      const msg = String(e?.message ?? e);
      dot.style.background = badge.style.background = colour("warn");
      state.textContent = "AllProxy: can't check";
      if (railBtn) railBtn.title = `AllProxy: can't check\n${msg}`;
      if (last !== "error") {
        note("warn", `Can't check: ${msg}`);
        last = "error";
      }
    } finally {
      busy = false;
    }
  }

  const open = () => !panel.classList.contains("hidden");
  refreshBtn.addEventListener("click", () => void check({ withLogs: true }));
  clearBtn.addEventListener("click", () => {
    entries = [];
    save();
    drawHistory();
  });

  // Two clicks to restart, so a stray click doesn't drop the proxy.
  let armed = 0;
  restartBtn.addEventListener("click", async () => {
    if (Date.now() - armed > 3000) {
      armed = Date.now();
      restartBtn.textContent = "Click again to restart";
      setTimeout(() => (restartBtn.textContent = "Restart"), 3000);
      return;
    }
    armed = 0;
    restartBtn.textContent = "Restarting…";
    restartBtn.disabled = true;
    note("warn", "Restart requested");
    try {
      const r = await siakap.run(`systemctl --user restart ${UNIT}`, { shell: SHELL, timeoutSecs: 30 });
      if (!r.ok) note("bad", `Restart failed: ${(r.stderr || r.stdout).trim().slice(0, 200)}`);
      siakap.toast(r.ok ? "AllProxy restarted." : "AllProxy restart failed. See its history.", r.ok ? "ok" : "error");
    } catch (e) {
      note("bad", `Restart failed: ${e?.message ?? e}`);
    } finally {
      restartBtn.disabled = false;
      restartBtn.textContent = "Restart";
      void check({ withLogs: true });
    }
  });

  // Live: every 10 s in the background, every 5 s with logs while the panel is open.
  let tick = 0;
  setInterval(() => {
    tick++;
    if (open()) void check({ withLogs: true });
    else if (tick % 2 === 0) void check();
  }, EVERY_MS / 2);
  new MutationObserver(() => open() && void check({ withLogs: true })).observe(panel, { attributes: true, attributeFilter: ["class"] });
  void check();
})();

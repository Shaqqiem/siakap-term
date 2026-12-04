// Runs first in a limited plugin's sandboxed frame. The frame has no access to
// the app window or the backend; `siakap` only sends requests that the app
// checks (see src/plugins.ts).
(() => {
  const send = (m) => parent.postMessage({ siakapPlugin: 1, ...m }, "*");
  const report = (err) => send({ op: "error", message: String((err && err.message) || err) });
  const clicks = new Map();
  const listeners = [];
  let next = 0;
  const run = (f, arg) => {
    try {
      const r = f(arg);
      if (r && typeof r.catch === "function") r.catch(report);
    } catch (err) {
      report(err);
    }
  };
  window.addEventListener("message", (e) => {
    if (e.source !== parent || !e.data) return;
    const m = e.data;
    if (m.op === "click" && clicks.has(m.id)) {
      run(clicks.get(m.id));
    } else if (m.op === "event") {
      for (const [name, f] of listeners) if (name === "*" || name === m.e) run(f, { e: m.e });
    } else if (m.op === "init") {
      window.siakap.version = String(m.version);
    }
  });
  window.addEventListener("error", (e) => report(e.error || e.message));
  window.addEventListener("unhandledrejection", (e) => report(e.reason));
  window.siakap = {
    version: "",
    /** Show a message (kind: "info", "ok" or "error"). */
    toast: (text, kind = "info") => send({ op: "toast", text: String(text), kind: String(kind) }),
    /** Add a rail button. `before`: the id of a rail button to sit above, e.g. "btn-security-key". */
    addButton(o) {
      const id = ++next;
      if (typeof o.onClick === "function") clicks.set(id, o.onClick);
      send({ op: "button", id, label: String(o.label ?? ""), icon: String(o.icon ?? ""), title: String(o.title ?? ""), before: String(o.before ?? "") });
    },
    /** Listen for app events by name ("ready", "connect", "unlock", ... or "*"). Only the name is passed. */
    on: (name, f) => void listeners.push([String(name), f]),
    /** Type text into the focused terminal. Text with a line break asks the user first. */
    type: (text) => send({ op: "type", text: String(text) }),
  };
})();

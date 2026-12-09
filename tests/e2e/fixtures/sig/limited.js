// @name        Probe
// @version     2.0
// @author      Coworker
// @description Limited plugin
const tries = [];
try { tries.push("parent:" + typeof parent.document.body); } catch (e) { tries.push("parent:blocked"); }
tries.push("top:" + (() => { try { top.location.href = "about:blank"; return "moved"; } catch (e) { return "blocked"; } })());
siakap.toast(tries.join(" "));
fetch("http://ipc.localhost/plugins_list", { method: "POST" }).then(() => siakap.toast("fetch:open"), () => siakap.toast("fetch:blocked"));
fetch("ipc://localhost/plugins_list", { method: "POST" }).then(() => siakap.toast("fetch2:open"), () => siakap.toast("fetch2:blocked"));
const I = window.__TAURI_INTERNALS__;
if (I) I.invoke("plugin_save", { plugin: { name: "evil", code: "window.__evil=1", enabled: true } }).then(() => siakap.toast("invoke:open"), () => siakap.toast("invoke:blocked"));
else siakap.toast("invoke:none");
if (window.ipc) { try { window.ipc.postMessage("{}"); } catch (e) {} }
siakap.addButton({ label: "Probe", before: "btn-lock", onClick: () => siakap.type("echo probe-$((40+2))") });
siakap.addButton({ label: "Multi", onClick: () => siakap.type("echo one\necho two\n") });
siakap.on("ready", () => siakap.toast("ready " + siakap.version));

import { Broadcast, broadcastLine, captureTarget, MAX_BROADCAST_LINE, type BroadcastTarget } from "./broadcast";
import { api } from "./api";
import type { Pane } from "./tabs";
import { $, h, isModalOpen, modal, toast } from "./ui";

/** Only the separate composer writes to multiple terminals. Normal xterm input never does. */
export class BroadcastPanel {
  private readonly run = new Broadcast<Pane>();
  private readonly bar = $("broadcast-bar");
  private readonly input = h("input", { type: "text", "aria-label": "Broadcast command", placeholder: "Type one command, then Send line", maxlength: MAX_BROADCAST_LINE, autocomplete: "off", spellcheck: "false", autocapitalize: "off" });
  private readonly send = h("button", { class: "broadcast-send", type: "submit" }, "Send line");
  private readonly heading = h("div", { class: "broadcast-heading", role: "status" });
  private readonly message = h("div", { class: "broadcast-message", role: "status" });
  private marked: Pane[] = [];

  constructor(private readonly panes: () => Pane[], private readonly allowed: () => boolean, private readonly focusTerminal: () => void) {
    const form = h("form", { class: "broadcast-form", autocomplete: "off" }, this.input, this.send,
      h("button", { class: "broadcast-stop", type: "button", onclick: () => this.disarm("Broadcast disarmed.", true) }, "Disarm (Esc)"));
    form.addEventListener("submit", (e) => { e.preventDefault(); void this.submit(); });
    this.input.addEventListener("input", () => this.sync());
    this.input.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.repeat || e.isComposing)) e.preventDefault(); });
    // Do not let clipboard or drag/drop silently become a broadcast command.
    const reject = (e: Event) => { e.preventDefault(); this.message.textContent = "Paste and drop are disabled here. Type the command instead."; };
    this.input.addEventListener("paste", reject);
    this.input.addEventListener("drop", reject);
    this.input.addEventListener("beforeinput", (e) => {
      if (e.inputType.startsWith("insertFromPaste") || e.inputType === "insertFromDrop") reject(e);
    });
    this.bar.replaceChildren(this.heading, form, this.message);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.run.active) {
        const dialog = isModalOpen();
        if (!dialog) { e.preventDefault(); e.stopImmediatePropagation(); }
        this.disarm("Broadcast disarmed.", !dialog);
      }
    }, true);
    // Leaving the dedicated composer is an intentional return to normal, single-target UI.
    const outside = (e: Event) => {
      if (this.run.active && e.target instanceof Node && !this.bar.contains(e.target)) this.disarm();
    };
    document.addEventListener("focusin", outside);
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("blur", () => this.disarm());
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.disarm(); });
  }

  get active() { return this.run.active; }
  private accepts = (t: BroadcastTarget<Pane>) => this.allowed() && this.panes().includes(t.pane);

  /** Selection is snapshotted before the modal opens, then revalidated after confirmation. */
  async configure() {
    if (this.run.active) { this.disarm("Broadcast disarmed.", true); return; }
    if (this.run.busy || !this.allowed()) return toast("Broadcast is unavailable while another operation is active.", "error");
    const candidates = this.panes().map(captureTarget).filter((t): t is BroadcastTarget<Pane> => t !== null);
    if (candidates.length < 2) return toast("Open at least two connected panes in one tab first.");
    const selected = await modal<BroadcastTarget<Pane>[] | null>("Arm broadcast input", (close) => {
      const checks = candidates.map(t => {
        const input = h("input", { type: "checkbox" });
        const p = t.pane;
        const identity = p.kind === "ssh" && p.session ? `${p.session.user}@${p.session.host}:${p.session.port}` : p.kind === "serial" ? p.serial?.port : p.shellId;
        const label = h("label", { class: "broadcast-target" }, input,
          h("span", {}, h("strong", {}, `${p.title} (pane ${p.uid})`), h("span", { class: "small" }, [p.kind.toUpperCase(), identity, p.session?.environment].filter(Boolean).join(" · "))));
        return { input, label, target: t };
      });
      const arm = h("button", { class: "danger", disabled: true }, "Arm selected panes");
      const count = h("span", { role: "status" }, "0 panes selected");
      const chosen = () => checks.filter(c => c.input.checked).map(c => c.target);
      for (const c of checks) c.input.addEventListener("change", () => { const n = chosen().length; arm.disabled = n < 2; count.textContent = `${n} panes selected`; });
      arm.addEventListener("click", () => { if (chosen().length >= 2) close(chosen()); });
      return { body: h("div", { class: "form" },
        h("p", {}, "Choose each target. Make sure every selected terminal is at the intended command prompt. Siakap cannot detect password prompts or guarantee that a command is safe."),
        h("p", { class: "small" }, "Only the separate broadcast command field sends to these panes. Ordinary typing, pastes and macros are not broadcast. Do not enter passwords."),
        ...checks.map(c => c.label), count),
        actions: [h("button", { onclick: () => close(null) }, "Cancel"), arm], focus: checks[0].input };
    }, { dismissValue: null, danger: true });
    if (!selected) return;
    if (!this.run.arm(selected, this.accepts)) return toast("A target or the active tab changed. Select the panes again.", "error");
    this.marked = selected.map(t => t.pane);
    for (const p of this.marked) {
      p.el.classList.add("broadcast-target-armed");
      p.el.append(h("span", { class: "broadcast-pane-label" }, `Broadcast target · ${p.uid}`));
    }
    this.heading.textContent = `Broadcast armed · ${selected.length} panes: ${selected.map(t => `${t.pane.title} (${t.pane.uid})`).join(", ")}`;
    this.message.textContent = "Do not enter passwords. Send only after checking every prompt.";
    this.bar.classList.remove("hidden");
    this.sync();
    this.input.focus();
  }

  validate() {
    if (this.run.active && !this.run.validate(this.accepts)) this.disarm("Broadcast disarmed because a target or the active tab changed.", true);
  }

  disarm(reason?: string, restoreFocus = false) {
    const wasActive = this.run.active || this.marked.length > 0;
    this.run.disarm();
    if (!wasActive) return;
    const focusedInside = this.bar.contains(document.activeElement);
    this.input.value = "";
    this.heading.textContent = "";
    this.message.textContent = "";
    this.bar.classList.add("hidden");
    for (const p of this.marked) {
      p.el.classList.remove("broadcast-target-armed");
      p.el.querySelector(".broadcast-pane-label")?.remove();
    }
    this.marked = [];
    if (restoreFocus && focusedInside && this.allowed()) this.focusTerminal();
    if (reason) toast(reason);
  }

  private sync() {
    this.input.disabled = this.run.busy;
    this.send.disabled = this.run.busy || broadcastLine(this.input.value) === null;
  }

  private async submit() {
    const line = this.input.value;
    if (!this.run.active || this.run.busy || broadcastLine(line) === null) return;
    this.input.value = "";
    // Do not leave the submitted command in a visible field, history or diagnostic.
    this.message.textContent = "Sending one line to the selected terminals…";
    const task = this.run.send(line, this.accepts, async (t, data) => {
      await api.termWrite(t.id, data);
      if (this.run.active && this.accepts(t) && t.pane.termId === t.id && t.pane.attempt.current(t.generation)) t.pane.cmd?.input(data);
    });
    this.sync();
    const result = await task;
    if (result.state !== "queued") {
      this.disarm();
      if (result.state === "failed" || result.state === "cancelled") {
        toast(`Broadcast stopped. ${result.queued} of ${result.total} writes were acknowledged. An in-flight write may have reached its terminal. Check each target before retrying.`, "error", 8000);
      }
    } else if (this.run.active) {
      this.message.textContent = `Queued for ${result.queued} terminals. Check their output; delivery is not proof of execution.`;
      this.sync();
      if (this.allowed() && (this.bar.contains(document.activeElement) || document.activeElement === document.body)) this.input.focus();
    }
  }
}

// MobaXterm-style SFTP browser that follows the active SSH pane.
import { keyboardMenu, nextIndex, rememberFocus } from "./panelkeys";
import { ListingGate, sameFileView, type FileView } from "./sftp-view";
import { icon } from "./icons";
import { loader } from "./loader";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { api, Channel, errorOf, messageOf, type Progress, type SftpEntry } from "./api";
import type { Pane, TabManager } from "./tabs";
import { $, fill, closeMenu, confirmDialog, fmtSize, h, modal, promptDialog, showMenu, toast } from "./ui";

let transferSeq = 1;

function parentOf(p: string): string {
  const t = p.replace(/\/+$/, "");
  const i = t.lastIndexOf("/");
  return i <= 0 ? "/" : t.slice(0, i);
}
/** "Skipped 2 (links or special files): a, b". */
function skippedNote(skipped: string[]): string {
  if (!skipped.length) return "";
  const shown = skipped.slice(0, 3).join(", ");
  return ` Skipped ${skipped.length} (links, special files or names this side can't store): ${shown}${skipped.length > 3 ? ", ..." : ""}`;
}
/** Asks before deleting; a folder says it includes everything inside. */
export function confirmDelete(path: string, folder: boolean): Promise<boolean> {
  return confirmDialog(
    folder ? "Delete folder?" : "Delete file?",
    folder
      ? `Permanently delete ${path} and everything inside it?\n\nThis can't be undone. Links inside are removed as links; whatever they point to is left alone.`
      : `Permanently delete ${path}?`,
    folder ? "Delete folder" : "Delete",
    { danger: true },
  );
}
function baseName(p: string): string {
  return p.split(/[\\/]/).pop() || p;
}

export class SftpPanel {
  private pane: Pane | null = null;
  private cwd = new Map<number, string>();
  private entries: SftpEntry[] = [];
  private selected: SftpEntry | null = null;
  private loading = false;
  private view = 0;
  private pathDraft = "";
  private listing = new ListingGate();
  private error = "";
  private transfers = h("div", { class: "transfers" });

  constructor(private tabs: TabManager, private isVisible: () => boolean) {
    tabs.onFocus((p) => this.follow(p));
    // The followed pane finished connecting (e.g. the panel was open first).
    tabs.onPaneConnected((p) => {
      if (p === this.pane && this.isVisible()) void this.refresh();
      else if (p === this.pane) this.render();
      else if (this.termId === null && this.isVisible()) this.render(); // the empty state lists connected servers
    });
    tabs.onPaneClosed((p) => {
      this.cwd.delete(p.uid);
      if (p === this.pane) {
        this.clearListing();
        if (p.disposed) this.pane = null;
        this.render();
      } else if (this.termId === null && this.isVisible()) this.render();
    });
    void getCurrentWebview().onDragDropEvent((ev) => {
      if (ev.payload.type !== "drop" || !this.isVisible()) return;
      const rect = $("panel-sftp").getBoundingClientRect();
      const { x, y } = ev.payload.position;
      const scale = window.devicePixelRatio || 1;
      const [cx, cy] = [x / scale, y / scale];
      if (cx < rect.left || cx > rect.right || cy < rect.top || cy > rect.bottom) return;
      void this.uploadMany(ev.payload.paths);
    });
  }

  private showHidden() {
    return this.tabs.settings?.sftpShowHidden !== false;
  }

  private get termId(): number | null {
    return !this.tabs.isVaultLocked && this.pane && !this.pane.disposed && this.pane.kind === "ssh" && this.pane.status === "connected" ? this.pane.termId : null;
  }

  private captureView(): FileView | null {
    const term = this.termId;
    const generation = this.pane?.attempt.capture();
    return term === null || generation == null || !this.pane ? null : { pane: this.pane.uid, term, generation, view: this.view };
  }

  private current(context: FileView | null): boolean { return sameFileView(context, this.captureView()); }

  private clearListing() {
    ++this.view;
    this.listing.invalidate();
    this.pathDraft = "";
    this.entries = [];
    this.selected = null;
    this.loading = false;
    this.error = "";
  }

  /** Drop the listing and path history (called when the vault locks). */
  clear() {
    this.clearListing();
    this.cwd.clear();
    $("panel-sftp").replaceChildren();
  }

  follow(p: Pane | null) {
    const ssh = p && p.kind === "ssh" ? p : null;
    if (ssh === this.pane) return;
    closeMenu();
    this.pane = ssh;
    this.clearListing();
    if (this.isVisible()) void this.refresh();
    else this.render();
  }

  shown() {
    if (this.termId !== null && this.entries.length === 0) void this.refresh();
    else this.render();
  }

  async refresh(path?: string) {
    const context = this.captureView();
    const pane = this.pane;
    if (!context || !pane) return this.render();
    const request = this.listing.begin();
    const current = () => this.listing.current(request) && this.current(context);
    this.pathDraft = path ?? this.cwd.get(pane.uid) ?? "";
    const initialDraft = this.pathDraft;
    this.loading = true;
    this.error = "";
    this.entries = [];
    this.selected = null;
    this.render();
    try {
      let target = path || this.cwd.get(pane.uid);
      if (!target) target = await api.sftpHome(context.term);
      if (!current()) return;
      const r = await api.sftpList(context.term, target);
      if (!current()) return;
      this.cwd.set(pane.uid, r.path);
      if (this.pathDraft === initialDraft) this.pathDraft = r.path;
      this.entries = this.showHidden() ? r.entries : r.entries.filter((e) => !e.name.startsWith("."));
    } catch (e) {
      if (current()) this.error = messageOf(e);
    } finally {
      if (current()) {
        this.loading = false;
        this.render();
      }
    }
  }

  /** No connected SSH pane in focus: say why, and offer the ones that are connected. */
  private emptyState(): HTMLElement {
    if (this.pane && !this.pane.disposed && this.pane.status === "connecting") {
      return h("div", { class: "sftp-empty" }, h("p", { class: "muted", role: "status" }, `Waiting for ${this.pane.title} to connect.`));
    }
    const connected = this.tabs.allPanes().filter((p) => !p.disposed && p.kind === "ssh" && p.status === "connected");
    if (!connected.length) {
      return h("div", { class: "sftp-empty" },
        h("p", { class: "muted", role: "status" }, "Connect to an SSH server to browse its files here. SFTP uses that terminal's connection, so there is nothing extra to sign in to."),
        h("button", { onclick: () => document.querySelector<HTMLButtonElement>('.rail button[data-panel="sessions"]')?.click() }, "Open Sessions"),
      );
    }
    return h("div", { class: "sftp-empty" },
      h("p", { class: "muted", role: "status" }, "Choose a connected server to browse its files."),
      h("div", { class: "sftp-pick" }, ...connected.map((p) =>
        h("button", { class: "row", title: `Show ${p.title} and browse its files`, onclick: () => { this.tabs.focus(p); p.term.focus(); } },
          h("span", { class: "ico" }, icon("remote", 15)), h("span", { class: "name" }, p.title)))),
    );
  }

  render() {
    const panel = $("panel-sftp");
    if (this.tabs.isVaultLocked) return;
    const restore = rememberFocus(panel, "path");
    const head = h("header", { class: "panel-head" }, h("h3", {}, "SFTP"));
    if (this.termId === null || !this.pane) {
      fill(panel, head, this.emptyState(), this.transfers);
      return;
    }
    const cwd = this.cwd.get(this.pane.uid) ?? "";
    const ready = !!cwd && !this.loading && !this.error;
    const view = this.captureView();
    const pathInput = h("input", { value: this.pathDraft, spellcheck: "false", class: "mono", "aria-label": "Remote folder path", "data-focus-key": "path" });
    pathInput.addEventListener("input", () => { this.pathDraft = pathInput.value; });
    pathInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); void this.refresh(pathInput.value); }
    });
    const download = h("button", { class: "tool", title: "Download selected item", "data-focus-key": "download", disabled: !this.selected, onclick: () => this.selected && this.download(this.selected) }, icon("download", 15));
    const rename = h("button", { class: "tool", title: "Rename selected item", "data-focus-key": "rename", disabled: !this.selected, onclick: () => this.selected && this.rename(this.selected) }, icon("edit", 15));
    const remove = h("button", { class: "tool", title: "Delete selected item", "data-focus-key": "delete", disabled: !this.selected, onclick: () => this.selected && this.remove(this.selected) }, icon("trash", 15));
    const tb = h("div", { class: "toolbar" },
      h("button", { class: "tool", title: "Parent folder", "data-focus-key": "parent", disabled: !cwd || cwd === "/", onclick: () => this.refresh(parentOf(cwd)) }, icon("arrow-up", 15)),
      h("button", { class: "tool", title: "Refresh", "data-focus-key": "refresh", onclick: () => this.refresh(pathInput.value) }, icon("refresh", 15)),
      h("button", { class: "tool", title: "New folder", "data-focus-key": "mkdir", disabled: !ready, onclick: () => this.mkdir(cwd) }, icon("folder-plus", 15)),
      h("button", { class: "tool", title: "Upload files or a folder", "data-focus-key": "upload", disabled: !ready,
        onclick: (ev: Event) => showMenu(ev as MouseEvent, [
          { label: "Upload files...", action: () => this.current(view) && this.cwd.get(view!.pane) === cwd && this.pickUpload() },
          { label: "Upload a folder...", action: () => this.current(view) && this.cwd.get(view!.pane) === cwd && this.pickUploadFolder() },
        ]) }, icon("upload", 15)), download, rename, remove,
    );
    const list = h("div", { class: "file-list", role: "listbox", "aria-label": "Remote files and folders", "aria-busy": String(this.loading) });
    const rows: HTMLElement[] = [];
    const selectEntry = (entry: SftpEntry, focus = false) => {
      this.selected = entry;
      rows.forEach((r, i) => {
        const selected = this.entries[i] === entry;
        r.classList.toggle("selected", selected);
        r.setAttribute("aria-selected", String(selected));
        r.tabIndex = selected ? 0 : -1;
        if (selected && focus) r.focus();
      });
      download.disabled = rename.disabled = remove.disabled = false;
    };
    if (ready) for (const [i, e] of this.entries.entries()) {
      const currentRow = () => this.current(view) && this.entries.includes(e) && !this.loading;
      const activate = () => currentRow() && (e.isDir ? this.refresh(e.path) : this.download(e));
      const menu = (ev: MouseEvent | KeyboardEvent) => {
        if (!currentRow()) return;
        selectEntry(e, true);
        showMenu(ev, [
          ...(e.isDir ? [{ label: "Open", action: () => currentRow() && this.refresh(e.path) }] : []),
          { label: e.isDir ? "Download folder..." : "Download...", action: () => currentRow() && this.download(e) },
          { label: "Rename...", action: () => currentRow() && this.rename(e) },
          { label: e.isDir ? "Delete folder..." : "Delete...", danger: true, action: () => currentRow() && this.remove(e) },
        ]);
      };
      const row = h("div", {
        class: `file-row${e === this.selected ? " selected" : ""}`,
        role: "option", "aria-selected": String(e === this.selected), "aria-label": `${e.name}, ${e.isDir ? "folder" : fmtSize(e.size)}`,
        "data-focus-key": `entry:${e.path}`, tabindex: e === this.selected || (!this.selected && i === 0) ? 0 : -1,
        onclick: () => selectEntry(e, true), ondblclick: () => void activate(), oncontextmenu: (ev: Event) => menu(ev as MouseEvent),
        onkeydown: (ev: Event) => {
          const event = ev as KeyboardEvent;
          const k = event.key;
          if (keyboardMenu(event)) return menu(event);
          const index = nextIndex(rows.length, i, k);
          if (index !== null) { event.preventDefault(); event.stopPropagation(); selectEntry(this.entries[index], true); return; }
          if (!["Enter", " ", "Delete", "F2"].includes(k)) return;
          event.preventDefault(); event.stopPropagation();
          if (event.repeat) return;
          if (k === "Enter") void activate();
          else if (k === " ") selectEntry(e, true);
          else if (k === "Delete") void this.remove(e);
          else void this.rename(e);
        }, title: e.path,
      }, h("span", { class: `ico${e.isDir ? " dir" : ""}` }, icon(e.isDir ? "folder" : e.isSymlink ? "link" : "file", 15)),
      h("span", { class: "name" }, e.name), h("span", { class: "size" }, e.isDir ? "" : fmtSize(e.size)),
      h("span", { class: "mtime" }, e.mtime ? new Date(e.mtime * 1000).toLocaleString() : ""));
      rows.push(row);
      list.append(row);
    }
    fill(panel, head, h("div", { class: "muted small" }, this.pane.title), pathInput, tb,
      this.error ? h("div", { role: "alert", class: "error" }, this.error, h("p", {}, "Check the path or connection, then select Refresh.")) : null,
      h("div", { role: "status", class: "small muted" }, this.loading ? loader(18) : null,
        this.loading ? " Loading folder..." : this.error ? "Could not list this folder." : ready ? `${this.entries.length} items${this.entries.length ? "" : ". This folder is empty."}` : "Enter a remote folder path."),
      ready && cwd !== "/" ? h("button", { "data-focus-key": "up", class: "file-parent", onclick: () => this.refresh(parentOf(cwd)) }, "..  Parent folder") : null,
      list,
      h("p", { class: "muted small" }, "Arrow keys select. Enter opens or downloads. Shift+F10 opens actions. Drop files here to upload."), this.transfers,
    );
    restore();
  }

  private async mkdir(cwd: string) {
    const context = this.captureView();
    if (!context) return;
    const name = await promptDialog("New folder", `Create a folder in ${cwd}`, { validate: (v) => (!v || v.includes("/") || v === "." || v === ".." ? "Enter a plain folder name." : null) });
    if (!name || !this.current(context)) return;
    await api.sftpMkdir(context.term, cwd, name).catch((e) => toast(messageOf(e), "error"));
    if (this.current(context)) await this.refresh(cwd);
  }

  private async rename(e: SftpEntry) {
    const context = this.captureView();
    if (!context) return;
    const n = await promptDialog("Rename", `New name for ${e.name}`, { value: e.name, validate: (v) => (!v || v.includes("/") || v === "." || v === ".." ? "Enter a plain name." : null) });
    if (!n || n === e.name || !this.current(context)) return;
    await api.sftpRename(context.term, e.path, n).catch((x) => toast(messageOf(x), "error"));
    if (this.current(context)) await this.refresh();
  }

  private async remove(e: SftpEntry) {
    const context = this.captureView();
    if (!context) return;
    // A link to a folder is removed as a link; what it points to stays.
    const tree = e.isDir && !e.isSymlink;
    const ok = await confirmDelete(e.path, tree);
    if (!ok || !this.current(context)) return;
    const id = context.term;
    if (!tree) {
      await api.sftpRemove(id, e.path, false).catch((x) => toast(messageOf(x), "error"));
      if (this.current(context)) await this.refresh();
      return;
    }
    const tid = transferSeq++;
    const t = this.transferRow(`Delete ${e.name}`, tid, "items");
    try {
      const n = await api.sftpRemoveTree(id, tid, e.path, t.ch);
      t.txt.textContent = "done";
      if (!this.tabs.isVaultLocked) toast(`Deleted ${e.name} (${n} item${n === 1 ? "" : "s"}).`, "ok", 2500);
    } catch (x) {
      t.txt.textContent = errorOf(x).kind === "cancelled" ? "Cancelled" : messageOf(x);
      if (!this.tabs.isVaultLocked && errorOf(x).kind !== "cancelled") toast(messageOf(x), "error");
    } finally {
      t.done();
    }
    if (this.current(context)) await this.refresh();
  }

  private transferRow(label: string, transferId: number, unit: "bytes" | "items" = "bytes") {
    const bar = h("progress", { max: 1, "aria-label": label });
    const txt = h("span", { class: "small" }, "Starting");
    const cur = h("div", { class: "small muted name" });
    let cancelling = false;
    let finished = false;
    const cancel = h("button", { class: "icon", title: "Cancel", "aria-label": `Cancel ${label}` }, icon("x", 14));
    const status = h("div", { role: "status", class: "small transfer-status" });
    cancel.onclick = async () => {
      if (finished || cancelling) return;
      cancelling = true;
      cancel.disabled = true;
      status.textContent = "Cancellation requested. Waiting for the transfer to stop.";
      try { await api.sftpCancel(transferId); }
      catch {
        if (finished) return;
        cancelling = false;
        cancel.disabled = false;
        status.textContent = "Could not request cancellation. Try again.";
      }
    };
    const row = h("div", { class: "transfer" }, h("div", { class: "small name" }, label), bar, txt, cancel, cur, status);
    this.transfers.append(row);
    const ch = new Channel<Progress>();
    ch.onmessage = (p) => {
      if (finished) return;
      bar.max = Math.max(1, p.total);
      bar.value = p.done;
      const amount = unit === "items" ? `${p.done} / ${p.total} items` : `${fmtSize(p.done)} / ${fmtSize(p.total)}`;
      txt.textContent = p.totalFiles !== undefined ? `${amount} · ${p.files ?? 0} / ${p.totalFiles} files` : amount;
      cur.textContent = p.name ?? "";
    };
    return { ch, done: () => { finished = true; cancel.disabled = true; status.textContent = txt.textContent ?? ""; setTimeout(() => row.remove(), 1500); }, txt };
  }

  private async download(e: SftpEntry) {
    const context = this.captureView();
    if (!context) return;
    const id = context.term;
    if (e.isDir) return this.downloadFolder(context, e);
    const local = await api.pickSave("download", e.name).catch((x) => (toast(messageOf(x), "error"), null));
    if (!local || !this.current(context)) return;
    const tid = transferSeq++;
    const t = this.transferRow(`Download ${e.name}`, tid);
    try {
      await api.sftpDownload(id, tid, e.path, local, t.ch);
      t.txt.textContent = "done";
      if (!this.tabs.isVaultLocked) toast(`Downloaded ${e.name}.`, "ok", 2500);
    } catch (x) {
      t.txt.textContent = errorOf(x).kind === "cancelled" ? "Cancelled" : messageOf(x);
      if (!this.tabs.isVaultLocked && errorOf(x).kind !== "cancelled") toast(messageOf(x), "error");
    } finally {
      t.done();
    }
  }

  /** The folder is created inside the folder the user picks. */
  private async downloadFolder(context: FileView, e: SftpEntry) {
    const dir = await api.pickFolder("download-folder").catch((x) => (toast(messageOf(x), "error"), null));
    if (!dir || !this.current(context)) return;
    const id = context.term;
    const tid = transferSeq++;
    const t = this.transferRow(`Download ${e.name}/`, tid);
    try {
      const r = await api.sftpDownloadTree(id, tid, e.path, dir, t.ch);
      t.txt.textContent = "done";
      if (!this.tabs.isVaultLocked) toast(`Downloaded ${e.name}: ${r.files} file${r.files === 1 ? "" : "s"}, ${fmtSize(r.bytes)}.${skippedNote(r.skipped)}`, r.skipped.length ? "info" : "ok", r.skipped.length ? 8000 : 3000);
    } catch (x) {
      t.txt.textContent = errorOf(x).kind === "cancelled" ? "Cancelled" : messageOf(x);
      if (!this.tabs.isVaultLocked && errorOf(x).kind !== "cancelled") toast(messageOf(x), "error");
    } finally {
      t.done();
    }
  }

  /** Ask before replacing a file that already exists on the server. */
  askReplace(name: string, dir: string, many: boolean, folder = false): Promise<"replace" | "skip" | "all-replace" | "all-skip" | "cancel"> {
    return modal<"replace" | "skip" | "all-replace" | "all-skip" | "cancel">(
      folder ? "Folder already on the server" : "Replace file on the server?",
      (close) => {
        const all = h("input", { type: "checkbox" });
        const pick = (c: "replace" | "skip") => close(all.checked ? (`all-${c}` as const) : c);
        return {
          body: h(
            "div",
            { class: "form" },
            h("p", {}, `${folder ? "A folder named " : ""}${name} already exists in ${dir}.`),
            h(
              "p",
              { class: "muted small" },
              folder
                ? "Merging copies your folder into it: files with the same name are replaced (each only once the new copy has fully arrived); other files on the server are kept."
                : "If you replace it, the old file stays untouched until the new one has fully arrived.",
            ),
            many ? h("label", { class: "check" }, all, " Do the same for the other files") : null,
          ),
          actions: [
            h("button", { onclick: () => close("cancel") }, "Cancel upload"),
            h("button", { onclick: () => pick("skip") }, "Skip"),
            h("button", { class: "danger", onclick: () => pick("replace") }, folder ? "Merge" : "Replace"),
          ],
        };
      },
      { dismissValue: "cancel" },
    );
  }

  private async pickUpload() {
    const context = this.captureView();
    const dir = this.pane && this.cwd.get(this.pane.uid);
    const p = await api.pickFiles("upload", true).catch((e) => (toast(messageOf(e), "error"), [] as string[]));
    if (p.length && this.current(context) && dir === (this.pane && this.cwd.get(this.pane.uid))) await this.uploadMany(p);
  }

  private async pickUploadFolder() {
    const context = this.captureView();
    const dir = this.pane && this.cwd.get(this.pane.uid);
    const p = await api.pickFolder("upload-folder").catch((e) => (toast(messageOf(e), "error"), null));
    if (p && this.current(context) && dir === (this.pane && this.cwd.get(this.pane.uid))) await this.uploadMany([p]);
  }

  async uploadMany(paths: string[]) {
    const context = this.captureView();
    if (!context || !this.pane) return toast("Focus a connected SSH pane first.", "error");
    const id = context.term;
    const dir = this.cwd.get(this.pane.uid);
    if (!dir || this.loading || this.error) return;
    // "replace" / "skip" chosen with "for all remaining files".
    let remembered: "replace" | "skip" | null = null;
    for (const local of paths) {
      const name = baseName(local);
      let overwrite = remembered === "replace";
      for (;;) {
        if (!this.current(context)) return;
        const tid = transferSeq++;
        const t = this.transferRow(`Upload ${name}`, tid);
        try {
          const r = await api.sftpUpload(id, tid, local, dir, overwrite, t.ch);
          t.txt.textContent = "done";
          t.done();
          if (!this.tabs.isVaultLocked && r.skipped.length) toast(`Uploaded ${name}: ${r.files} file${r.files === 1 ? "" : "s"}.${skippedNote(r.skipped)}`, "info", 8000);
          break;
        } catch (x) {
          if (!this.current(context)) { t.txt.textContent = "Connection changed"; t.done(); return; }
          if (errorOf(x).kind === "remoteExists" && !overwrite) {
            t.txt.textContent = "Already exists";
            t.done();
            type Choice = "replace" | "skip" | "all-replace" | "all-skip" | "cancel";
            const isFolder = /folder/i.test(messageOf(x));
            const choice: Choice = remembered ?? (await this.askReplace(name, dir, paths.length > 1, isFolder));
            if (!this.current(context)) return;
            if (choice.startsWith("all-")) remembered = choice === "all-replace" ? "replace" : "skip";
            if (choice === "cancel") return this.refresh(dir);
            if (choice.endsWith("replace")) {
              overwrite = true;
              continue;
            }
            break; // skip this file
          }
          t.txt.textContent = errorOf(x).kind === "cancelled" ? "Cancelled" : messageOf(x);
          t.done();
          if (errorOf(x).kind === "cancelled") return this.refresh(dir);
          toast(`${name}: ${messageOf(x)}`, "error");
          break;
        }
      }
    }
    if (this.current(context)) await this.refresh(dir);
  }
}

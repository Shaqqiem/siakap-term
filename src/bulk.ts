// Deleting many sessions or macros at once (everything, or a folder and what's
// inside), always behind a confirmation where you type how many will go.
import { api, messageOf } from "./api";
import { confirmDialog, h, modal, toast } from "./ui";

/** What a backup file holds; shown on export so nobody is surprised. */
export const SCRAMBLED_NOTE = "Scrambled so it can't be read at a glance. Only Siakap can open it. Never includes saved passwords.";

/**
 * Export a Siakap backup through the save dialog. Scrambled by default; `plain`
 * writes readable JSON (for the Siakap Tabby plugin) after a warning.
 */
export async function exportBackup(scope: "macros" | "all", plain = false): Promise<boolean> {
  if (plain && !(await confirmDialog("Export a plain file?",
    h("div", {},
      h("p", {}, "Anyone who opens this file can read:"),
      h("p", { class: "muted" }, scope === "all"
        ? "host names, ports, user names, private key file paths, jump hosts, port forwards, macro scripts and startup commands."
        : "macro scripts and folder names."),
      h("p", {}, "Saved passwords are never included. Use this only for the Siakap Tabby plugin, and delete the file when you are done.")),
    "Export plain file"))) return false;
  const name = (scope === "all" ? "siakap-backup" : "siakap-macros") + (plain ? "-plain" : "") + ".json";
  const p = await api.pickSave("export", name).catch((e) => (toast(messageOf(e), "error"), null));
  if (!p) return false;
  try {
    await api.backupExportFile(p, scope, plain);
    const what = scope === "all" ? "Sessions, macros, folders and startup commands exported." : "Macros and folders exported.";
    toast(plain ? `${what} Plain file, readable by anyone. No passwords.` : `${what} ${SCRAMBLED_NOTE}`, "ok");
    return true;
  } catch (e) {
    toast(messageOf(e), "error");
    return false;
  }
}

/** Is `folder` the folder `path` or inside it? (Same rule as the backend.) */
export function inFolder(folder: string, path: string): boolean {
  return !path || folder === path || folder.startsWith(path + "/");
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * "Delete all macros?" / "Delete folder Prod and its 4 sessions?". Delete is
 * only enabled once the number is typed. Offers a backup first.
 */
export function confirmBulkDelete(kind: "macros" | "sessions", count: number, folder: string): Promise<boolean> {
  const one = kind === "macros" ? "macro" : "session";
  const all = !folder;
  return modal<boolean>(
    all ? `Delete all ${kind}?` : `Delete folder ${folder}?`,
    (close) => {
      const input = h("input", { "data-f": "bulk-count", inputmode: "numeric", autocomplete: "off", spellcheck: "false", placeholder: String(count) }) as HTMLInputElement;
      const del = h("button", { class: "danger", "data-f": "bulk-delete", disabled: true, onclick: () => close(true) }, all ? `Delete ${plural(count, one)}` : "Delete folder") as HTMLButtonElement;
      input.addEventListener("input", () => (del.disabled = input.value.trim() !== String(count)));
      input.addEventListener("keydown", (e) => e.key === "Enter" && !del.disabled && close(true));
      return {
        body: h(
          "div",
          { class: "form" },
          h(
            "p",
            {},
            all
              ? `This permanently deletes all ${plural(count, one)} and their folders. It can't be undone.`
              : `This permanently deletes the folder ${folder}, its subfolders and the ${plural(count, one)} inside. It can't be undone.`,
          ),
          kind === "sessions"
            ? h("p", { class: "muted small" }, "Their saved passwords go too. Open tabs keep running, and trusted servers are kept.")
            : h("p", { class: "muted small" }, "Sessions that ran one of these after connecting simply won't any more."),
          h(
            "div",
            { class: "inline" },
            h("button", { type: "button", "data-f": "bulk-export", onclick: () => void exportBackup(kind === "macros" ? "macros" : "all") }, "Export a backup first"),
          ),
          h("label", { class: "field" }, h("span", {}, `Type ${count} to confirm`), input),
        ),
        actions: [h("button", { onclick: () => close(false) }, "Cancel"), del],
        focus: input,
      };
    },
    { dismissValue: false },
  );
}

/** Delete sessions or macros in `folder` ("" = all), after confirming. */
export async function bulkDelete(kind: "macros" | "sessions", count: number, folder: string, done: () => Promise<void> | void): Promise<void> {
  if (count === 0) {
    toast(folder ? "That folder is empty." : `There are no ${kind} to delete.`, "info", 2500);
    return;
  }
  if (!(await confirmBulkDelete(kind, count, folder))) return;
  try {
    const n = kind === "macros" ? await api.macrosDeleteMany(folder, count) : await api.sessionsDeleteMany(folder, count);
    toast(`Deleted ${plural(n, kind === "macros" ? "macro" : "session")}${folder ? ` and the folder ${folder}` : ""}.`, "ok", 3000);
  } catch (e) {
    toast(messageOf(e), "error");
  } finally {
    await done();
  }
}

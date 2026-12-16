// Settings → Plugins → Sources: GitHub repositories (github.com or a company
// GitHub server) that list plugins, and the Browse plugins window. Sources are
// only read when the user clicks Browse plugins.

import { messageOf } from "./api";
import { marketState } from "./marketstate";
import { pluginApi, unloadPlugin, type MarketEntry, type MarketSource, type Plugin, type PluginSourceView } from "./plugins";
import { confirmDialog, h, modal, toast } from "./ui";

/** The sources list with Add source..., Token... and Remove. */
export function sourcesBlock(): HTMLElement {
  const list = h("div", { class: "plugin-sources" });
  const draw = async () => {
    const sources = await pluginApi.sources().catch(() => [] as PluginSourceView[]);
    list.replaceChildren(
      ...(sources.length
        ? sources.map((s) => {
            const token = h("button", { type: "button", class: "small-btn", "data-f": "source-token", title: `Access token for ${s.url}`, onclick: () => void editToken(s, draw) }, s.hasToken ? "Change token..." : "Add token...");
            const remove = h("button", { type: "button", class: "small-btn", "data-f": "source-remove", title: `Remove ${s.url}`, onclick: async () => {
              if (!(await confirmDialog("Remove source", `Stop listing plugins from ${s.url}? Plugins you installed from it stay installed.`, "Remove", { danger: true }))) return;
              await pluginApi.removeSource(s.id).catch((e) => toast(messageOf(e), "error"));
              void draw();
            } }, "Remove");
            return h("div", { class: "plugin-source" },
              h("div", { class: "set-text" }, h("div", { class: "set-label mono-ish" }, s.url), h("div", { class: "set-desc" }, [s.branch && `Branch ${s.branch}`, s.hasToken ? "Access token saved" : "No access token (public repository)"].filter(Boolean).join(". "))),
              h("div", { class: "plugin-actions" }, token, remove));
          })
        : [h("p", { class: "muted small" }, "No sources yet. Add a GitHub repository that has an index.json of plugins.")]),
    );
  };
  void draw();
  const add = h("button", { type: "button", "data-f": "source-add", onclick: () => void addSource(draw) }, "Add source...");
  return h("div", { class: "plugin-sources-block" }, h("div", { class: "inline" }, add), list);
}

async function addSource(redraw: () => Promise<void>) {
  const added = await modal<boolean>("Add plugin source", (close) => {
    const repo = h("input", { type: "text", placeholder: "owner/repo or https://github.example.com/team/plugins", spellcheck: "false", autocomplete: "off", "data-f": "source-repo" }) as HTMLInputElement;
    const branch = h("input", { type: "text", placeholder: "Default branch", spellcheck: "false", autocomplete: "off", "data-f": "source-branch" }) as HTMLInputElement;
    const token = h("input", { type: "password", placeholder: "Only for a private repository", spellcheck: "false", autocomplete: "off", "data-f": "source-token-input" }) as HTMLInputElement;
    const err = h("div", { class: "error" });
    const submit = async () => {
      try {
        await pluginApi.addSource(repo.value, branch.value, token.value);
        token.value = "";
        close(true);
      } catch (e) {
        err.textContent = messageOf(e);
      }
    };
    for (const i of [repo, branch, token]) i.addEventListener("keydown", (e) => e.key === "Enter" && (e.preventDefault(), void submit()));
    return {
      body: h("div", {},
        h("label", { class: "field" }, h("span", {}, "Repository"), repo, h("small", { class: "muted" }, "On github.com, or your company's GitHub server (use its full link).")),
        h("label", { class: "field" }, h("span", {}, "Branch (optional)"), branch),
        h("label", { class: "field" }, h("span", {}, "Access token (optional)"), token, h("small", { class: "muted" }, "Needed for a private or company repository. A read-only token is enough. It stays in the vault and is only sent to this repository's GitHub server.")),
        err),
      actions: [h("button", { onclick: () => close(false) }, "Cancel"), h("button", { class: "primary", "data-f": "source-add-ok", onclick: () => void submit() }, "Add")],
      focus: repo,
    };
  }, { dismissValue: false });
  if (added) {
    toast("Source added. Click Browse plugins to see what it offers.", "ok");
    await redraw();
  }
}

async function editToken(s: PluginSourceView, redraw: () => Promise<void>) {
  const saved = await modal<boolean>(`Access token for ${s.url}`, (close) => {
    const token = h("input", { type: "password", placeholder: s.hasToken ? "Paste a new token to replace it" : "Paste a token", spellcheck: "false", autocomplete: "off" }) as HTMLInputElement;
    const err = h("div", { class: "error" });
    const save = async (value: string) => {
      try {
        await pluginApi.setSourceToken(s.id, value);
        close(true);
      } catch (e) {
        err.textContent = messageOf(e);
      }
    };
    return {
      body: h("div", {}, h("label", { class: "field" }, h("span", {}, "Access token"), token, h("small", { class: "muted" }, "Only sent to this repository's GitHub server.")), err),
      actions: [
        h("button", { onclick: () => close(false) }, "Cancel"),
        ...(s.hasToken ? [h("button", { class: "danger", onclick: () => void save("") }, "Remove token")] : []),
        h("button", { class: "primary", onclick: () => void save(token.value) }, "Save"),
      ],
      focus: token,
    };
  }, { dismissValue: false });
  if (saved) await redraw();
}

/** Download a listed plugin, check it, ask, install, and start it. */
async function installFrom(src: MarketSource["source"], e: MarketEntry, update: boolean, onChanged: () => void): Promise<boolean> {
  const f = await pluginApi.marketGet(src.id, e.file, e.sha256);
  if (f.name !== e.name || f.author !== e.author) throw new Error(`The file is "${f.name}" by ${f.author}, but the source lists "${e.name}" by ${e.author}. It was not installed.`);
  const body = h("div", {},
    h("p", {}, h("strong", {}, `${f.name} ${f.version}`), ` by ${f.author}`),
    h("p", { class: "muted small" }, `From ${src.url}`),
    f.description ? h("p", { class: "pre" }, f.description) : "",
    h("div", { class: "callout danger plugin-level" },
      h("p", {}, h("strong", {}, "This plugin gets full access. "), "It runs inside Siakap and can run commands on this PC and in WSL, use your sessions and saved passwords, and read and type in your terminals."),
      h("p", {}, f.signature ? "Signed by your team, and unchanged since." : "Not signed: nobody has vouched for this file. Read it first if you didn't write it.")),
  );
  if (!(await confirmDialog(update ? `Update ${f.name}?` : "Install plugin with full access?", body, update ? "Update" : "Install"))) return false;
  const replaced = unloadPlugin(await pluginApi.installSigned(f));
  onChanged();
  toast(replaced || update ? `${f.name} updated to ${f.version}.` : `${f.name} installed.`, "ok");
  return true;
}

/** The Browse plugins window: everything the sources list, with Install / Update. */
export async function browsePlugins(onChanged: () => void) {
  const sources = await pluginApi.sources().catch(() => [] as PluginSourceView[]);
  if (!sources.length) return void toast("Add a plugin source first.", "info");
  await modal<void>("Browse plugins", (close) => {
    const body = h("div", { class: "market" }, h("p", { class: "muted" }, `Reading ${sources.length === 1 ? "1 source" : `${sources.length} sources`}...`));
    let market: MarketSource[] = [];
    const draw = async () => {
      const { plugins } = await pluginApi.list().catch(() => ({ plugins: [] as Plugin[] }));
      let updates = 0;
      const groups = market.map((m) => {
        const rows = m.plugins.map((e) => {
          const { state, have } = marketState(e, plugins);
          if (state === "update") updates++;
          const act = async (b: HTMLButtonElement) => {
            b.disabled = true;
            try {
              if (await installFrom(m.source, e, state === "update", onChanged)) await draw();
            } catch (err) {
              toast(messageOf(err), "error", 8000);
            }
            b.disabled = false;
          };
          const control =
            state === "install" || state === "update"
              ? (() => {
                  const b = h("button", { type: "button", class: state === "update" ? "primary small-btn" : "small-btn", "data-f": `market-${state}`, title: `${state === "update" ? "Update" : "Install"} ${e.name}` }, state === "update" ? `Update ${have} → ${e.version}` : "Install") as HTMLButtonElement;
                  b.addEventListener("click", () => void act(b));
                  return b;
                })()
              : h("span", { class: "muted small", "data-f": `market-${state}` }, state === "installed" ? "Installed" : state === "newer" ? `You have ${have}` : `Name used by ${have || "another plugin"}`);
          return h("div", { class: "market-row" },
            h("div", { class: "set-text" }, h("div", { class: "set-label" }, `${e.name} ${e.version}`, h("span", { class: "muted" }, ` by ${e.author}`)), e.description ? h("div", { class: "set-desc" }, e.description) : null),
            control);
        });
        return h("section", { class: "market-source" },
          h("h3", {}, m.source.url, m.source.branch ? h("span", { class: "muted" }, ` (${m.source.branch})`) : null),
          m.error ? h("p", { class: "callout danger" }, m.error) : rows.length ? h("div", {}, ...rows) : h("p", { class: "muted small" }, "It lists no plugins."));
      });
      body.replaceChildren(h("p", { class: "muted", "data-f": "market-summary" }, updates ? `${updates === 1 ? "1 update" : `${updates} updates`} available.` : "Everything you installed from these sources is up to date."), ...groups);
    };
    void pluginApi
      .market()
      .then((m) => ((market = m), draw()))
      .catch((e) => body.replaceChildren(h("p", { class: "callout danger" }, messageOf(e))));
    return { body, actions: [h("button", { class: "primary", onclick: () => close() }, "Close")] };
  }, { wide: true });
}

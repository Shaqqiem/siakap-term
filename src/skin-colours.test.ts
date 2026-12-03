import { test } from "node:test";
import assert from "node:assert/strict";
import { BUILTIN_THEMES } from "./themes.ts";
import { CHROME_SURFACES, CHROME_TEXT, chromeColours, contrastRatio, DEFAULT_CHROME, readableChrome } from "./skin-colours.ts";

function check(p: Record<string, string>, label: string) {
  for (const s of CHROME_SURFACES) {
    for (const t of [...CHROME_TEXT, "--dot-accent"]) assert.ok(contrastRatio(p[t], p[s]) >= 4.5, `${label}: ${t} against ${s}`);
    assert.ok(contrastRatio(p["--control-border"], p[s]) >= 3, `${label}: field border against ${s}`);
  }
  for (const [fill, text] of [["--accent", "--accent-fg"], ["--err", "--err-fg"], ["--dot-accent", "--dot-accent-fg"]]) {
    assert.ok(contrastRatio(p[fill], p[text]) >= 4.5, `${label}: ${text} on ${fill}`);
  }
}

test("opaque chrome tokens meet contrast for every built-in theme with skin on or off", () => {
  for (const theme of BUILTIN_THEMES) for (const appSkin of [true, false]) {
    const s = { ...theme, uiColors: theme.ui ?? {}, appSkin };
    const before = JSON.stringify(s);
    check(chromeColours(s), `${theme.name}, app skin ${appSkin}`);
    assert.equal(JSON.stringify(s), before, "must not mutate settings or terminal palette");
  }
});

test("custom low-contrast and conflicting surfaces are corrected only at render time", () => {
  for (const bg of ["#000000", "#777777", "#808080", "#ffffff", "#0000ff", "#00ff00"]) {
    const raw = { "--bg": bg, "--bg2": "#ffffff", "--bg3": "#000000", "--hover": "#888888", "--fg": bg, "--muted": bg, "--accent": bg, "--ok": bg, "--warn": bg, "--err": bg, "--accent-fg": bg };
    const before = { ...raw };
    check(readableChrome(raw), bg);
    assert.deepEqual(raw, before);
  }
});

test("valid explicit chrome colours remain unchanged and borders are independent", () => {
  const raw = { ...DEFAULT_CHROME, "--fg": "#f4f4f4", "--accent": "#aaddff", "--accent-fg": "#000000", "--line": "#202020" };
  const p = readableChrome(raw);
  check(p, "custom dark");
  for (const k of ["--bg", "--fg", "--accent", "--accent-fg", "--line"]) assert.equal(p[k], raw[k]);
  assert.notEqual(p["--control-border"], p["--line"]);
});

test("invalid terminal colours fall back without failing the interface", () => {
  check(chromeColours({ background: "invalid", foreground: "invalid", accent: "invalid", palette: [], uiColors: { text: "invalid" }, appSkin: true }), "fallback");
  assert.equal(contrastRatio("#000", "#fff"), 21);
  const unknown = readableChrome({ "--unknown": "#ffffff" });
  assert.equal(unknown["--unknown"], undefined);
  const polluted = chromeColours({ background: "#000", foreground: "#fff", accent: "", palette: [], uiColors: { constructor: "#ffffff" }, appSkin: true });
  assert.equal(Object.keys(polluted).length, Object.keys(readableChrome(DEFAULT_CHROME)).length);
});

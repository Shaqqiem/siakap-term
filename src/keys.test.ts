import { test } from "node:test";
import assert from "node:assert/strict";
import { actionFor, comboOf, keysFor, setCustomKeys, splitCombo, stealsFromTerminal, usableCombo } from "./keys.ts";

const ev = (code: string, m: { ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean } = {}) =>
  ({ code, ctrlKey: !!m.ctrl, altKey: !!m.alt, shiftKey: !!m.shift, metaKey: !!m.meta }) as KeyboardEvent;

test("key presses become combos", () => {
  assert.equal(comboOf(ev("KeyT", { ctrl: true, shift: true })), "Ctrl+Shift+T");
  assert.equal(comboOf(ev("Equal", { ctrl: true })), "Ctrl+=");
  assert.equal(comboOf(ev("NumpadAdd", { ctrl: true })), "Ctrl+Num+");
  assert.equal(comboOf(ev("F2", { alt: true })), "Alt+F2");
  assert.equal(comboOf(ev("ShiftLeft", { shift: true })), "", "a modifier on its own");
});

test("combos are checked", () => {
  assert.deepEqual(splitCombo("Ctrl+Num+"), { mods: ["Ctrl"], key: "Num+" });
  assert.ok(usableCombo("Ctrl+Num+") && usableCombo("Alt+F2") && usableCombo("F5") && usableCombo("Ctrl+Shift+T"));
  assert.ok(!usableCombo("T") && !usableCombo("Shift+T") && !usableCombo("") && !usableCombo("Ctrl+Ctrl+T") && !usableCombo("Hyper+T"));
  assert.match(stealsFromTerminal("Ctrl+C") ?? "", /stopping/);
  assert.equal(stealsFromTerminal("Ctrl+Shift+C"), null);
});

test("defaults, custom keys and turning one off", () => {
  setCustomKeys({});
  assert.equal(actionFor(ev("KeyC", { ctrl: true }), "terminal"), "copy", "Ctrl+C copies (when text is selected)");
  assert.equal(actionFor(ev("KeyV", { ctrl: true }), "terminal"), "paste");
  assert.equal(actionFor(ev("KeyC", { ctrl: true, shift: true }), "terminal"), "copy");
  assert.equal(actionFor(ev("KeyT", { ctrl: true, shift: true })), "newTab");
  assert.equal(actionFor(ev("Minus", { ctrl: true })), "zoomOut");
  assert.equal(actionFor(ev("Equal", { ctrl: true, shift: true })), "zoomIn", "Ctrl and + on most keyboards");
  assert.equal(actionFor(ev("KeyT", { ctrl: true, shift: true }), "terminal"), null, "app actions aren't terminal ones");
  setCustomKeys({ newTab: "Alt+T", zoomIn: "" });
  assert.equal(actionFor(ev("KeyT", { alt: true })), "newTab");
  assert.equal(actionFor(ev("KeyT", { ctrl: true, shift: true })), null, "the old key is free");
  assert.equal(actionFor(ev("Equal", { ctrl: true })), null, "no shortcut");
  assert.deepEqual(keysFor("zoomIn"), []);
  setCustomKeys({});
});

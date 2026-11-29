import { test } from "node:test";
import assert from "node:assert/strict";
import { keyButtonVisible } from "./platform.ts";

test("the Key button shows only where it can work", () => {
  const both = { usbipd: true, wsl: true };
  assert.equal(keyButtonVisible(true, "auto", both), true);
  assert.equal(keyButtonVisible(true, undefined, both), true, "older settings without the field: automatic");
  assert.equal(keyButtonVisible(true, "auto", { usbipd: false, wsl: true }), false, "WSL but no usbipd-win");
  assert.equal(keyButtonVisible(true, "auto", { usbipd: true, wsl: false }), false, "usbipd but no WSL (a VM user)");
  assert.equal(keyButtonVisible(true, "auto", null), false, "not checked yet");
  assert.equal(keyButtonVisible(true, "always", { usbipd: false, wsl: false }), true);
  assert.equal(keyButtonVisible(true, "never", both), false);
  assert.equal(keyButtonVisible(false, "always", both), false, "never on Mac or Linux");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { keyButtonVisible, keyState, localWhere } from "./platform.ts";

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

test("Key button colour follows where the key is", () => {
  assert.equal(keyState(true, { connected: true, attached: true }).state, "on", "attached to WSL: green");
  assert.equal(keyState(true, { connected: true, attached: false }).state, "off", "on Windows: amber");
  assert.equal(keyState(true, { connected: false, attached: false }).state, "na", "no key: grey");
  assert.equal(keyState(false, { connected: true, attached: true }).state, "na", "no usbipd / WSL: grey");
  assert.equal(keyState(true, null).state, "", "not known yet");
});

test("status bar reads the WSL distro and the folder from the title", () => {
  assert.deepEqual(localWhere("wsl:Ubuntu-22.04", "devops@PC-01: ~/src/siakap"), { distro: "Ubuntu-22.04", folder: "~/src/siakap" });
  assert.deepEqual(localWhere("wsl:Debian", "root@box: /etc"), { distro: "Debian", folder: "/etc" });
  assert.deepEqual(localWhere("pwsh", "C:\\Users\\me"), { distro: "", folder: "C:\\Users\\me" });
  assert.deepEqual(localWhere("wsl:Ubuntu", "vim notes.md"), { distro: "Ubuntu", folder: "vim notes.md" });
});

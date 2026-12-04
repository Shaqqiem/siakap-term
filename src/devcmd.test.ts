import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanScript, nameFromCommand } from "./devcmd.ts";

test("a pasted command gets a short name from its program", () => {
  assert.equal(nameFromCommand("usbipd attach --wsl --busid 2-2"), "usbipd");
  assert.equal(nameFromCommand("\n  C:\\Tools\\fix-key.exe --force\nsecond"), "fix-key");
  assert.equal(nameFromCommand("/usr/bin/sudo service ssh start"), "sudo");
  assert.equal(nameFromCommand("   "), "Action");
});

test("blank lines around a paste are dropped, the lines inside are kept", () => {
  assert.equal(cleanScript("\r\n\r\necho a\r\n\r\necho b  \r\n\n"), "echo a\n\necho b");
  assert.equal(cleanScript(" \n\t\n"), null);
});

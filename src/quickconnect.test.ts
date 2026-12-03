import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuickConnect, quickSession } from "./quickconnect.ts";
test("quick SSH parses explicit destinations", () => {
  assert.deepEqual(parseQuickConnect("admin@switch:2222"), {user:"admin",host:"switch",port:2222});
  assert.equal(parseQuickConnect("a@[2001:db8::1]")?.host, "2001:db8::1");
  assert.equal(parseQuickConnect("a@host")?.port, 22);
});
test("quick SSH rejects invalid ports and credential URL syntax", () => {
  for (const v of ["a@host:0", "a@host:65536", "a:secret@host", "ssh://a@host", "a@-host", "a@host/path", "a@host\nfoo"]) assert.equal(parseQuickConnect(v), null, v);
});
test("quick session has no saved credentials or startup actions", () => {
  const s = quickSession(parseQuickConnect("a@host")!);
  assert.equal(s.id, ""); assert.equal(s.hasPassword, false); assert.equal(s.startupEnabled, false); assert.equal(s.postConnectMacro, null);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesSearch } from "./searchmatch.ts";
test("search matches words across fields in any order", () => {
  assert.ok(matchesSearch("  PACK  icon ", "Appearance", "icons icon pack"));
  assert.ok(matchesSearch("terminal wallpaper", "Terminal", "Wallpaper background"));
  assert.ok(matchesSearch("", "anything"));
  assert.ok(!matchesSearch("icon missing", "icon pack"));
});

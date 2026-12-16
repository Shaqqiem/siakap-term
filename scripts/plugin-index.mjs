#!/usr/bin/env node
// Build the index.json of a plugin source repository.
//
//   node scripts/plugin-index.mjs <repo-folder>
//
// Lists every .siakap-plugin and .js file under <repo-folder>/plugins with its
// name, version, author, description and SHA-256, and writes
// <repo-folder>/index.json. Run it after adding or signing a plugin, then
// commit and push both. Siakap installs a file only if it matches its checksum
// here (and, when it asks for full access, carries a valid signature).

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = process.argv[2];
if (!root || !existsSync(join(root, "plugins"))) {
  console.error("Usage: node scripts/plugin-index.mjs <repo-folder>   (the folder needs a plugins/ folder)");
  process.exit(1);
}

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(siakap-plugin|js)$/.test(name)) files.push(p);
  }
};
walk(join(root, "plugins"));

// Same rules as Siakap (core/src/plugin_market.rs): letters, digits, . _ - in each part.
const okPath = (p) => p.length <= 200 && p.split("/").every((s) => /^[A-Za-z0-9._-]{1,100}$/.test(s) && s !== "." && s !== "..");

const plugins = [];
for (const path of files) {
  const bytes = readFileSync(path);
  const text = bytes.toString("utf8");
  let meta;
  if (text.trimStart().startsWith("{")) {
    meta = JSON.parse(text);
  } else {
    meta = {};
    for (const line of text.split("\n")) {
      const m = line.trim().match(/^\/\/\s*@(\w+)\s*(.*)$/);
      if (m && !(m[1] in meta)) meta[m[1]] = m[2].trim();
    }
  }
  const file = relative(root, path).split(sep).join("/");
  if (!okPath(file)) {
    console.error(`skipped ${file}: use only letters, digits, . _ - in file and folder names`);
    continue;
  }
  if (!meta.name || !meta.version || !meta.author) {
    console.error(`skipped ${file}: it needs a name, version and author`);
    continue;
  }
  plugins.push({
    name: meta.name,
    version: meta.version,
    author: meta.author,
    description: meta.description ?? "",
    file,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
  console.log(`${meta.name} ${meta.version}  ${file}${meta.signature ? "  (signed)" : ""}`);
}

writeFileSync(join(root, "index.json"), JSON.stringify({ format: 1, plugins }, null, 2) + "\n");
console.log(`index.json: ${plugins.length} plugin(s)`);

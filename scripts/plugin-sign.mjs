#!/usr/bin/env node
// Sign Siakap plugins so coworkers can install them without the admin password.
//
//   node scripts/plugin-sign.mjs keygen [key.pem]
//       Makes your signing key (once; run again, it keeps the one you have) and
//       adds its public key to core/plugin-keys.txt, so the next Siakap you
//       build trusts plugins you sign. The private key goes to
//       ~/.siakap/plugin-key.pem: keep it secret and backed up, never commit it.
//
//   node scripts/plugin-sign.mjs sign plugin.js [key.pem]
//       Writes <name>.siakap-plugin next to plugin.js. plugin.js starts with
//       header lines like a userscript:
//         // @name        Force attach
//         // @version     1.0
//         // @author      IT team
//         // @description Adds a button that attaches the security key
//         // @grant       full
//       (the @grant line only if it needs the whole app; see below)
//
// Without `@grant full` a plugin is limited: it runs sandboxed and can add
// buttons, show messages and type into the focused terminal. Coworkers can
// install a limited plugin as the plain .js file, no signature needed. With
// `@grant full` it can use everything in Siakap, and only installs when signed
// by a key in core/plugin-keys.txt.
//
// The signed message must match `message()` in core/src/plugin_sign.rs.

import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { basename, dirname, join } from "node:path";

const die = (m) => {
  console.error(m);
  process.exit(1);
};

const DEFAULT_KEY = join(homedir(), ".siakap", "plugin-key.pem");
const KEYS_FILE = fileURLToPath(new URL("../core/plugin-keys.txt", import.meta.url));

const b64 = (b64url) => Buffer.from(b64url, "base64url").toString("base64");

function header(code) {
  const meta = {};
  for (const m of code.matchAll(/^\s*\/\/\s*@(name|version|author|description|grant)\s+(.+?)\s*$/gm)) meta[m[1]] ??= m[2];
  return meta;
}

function message(p) {
  const fields = [p.name, p.version, p.author, p.description, p.grant, p.code];
  if (fields.some((f) => f.includes("\0"))) throw new Error("A field contains a NUL character.");
  return Buffer.concat([Buffer.from("siakap-plugin-v1"), ...fields.flatMap((f) => [Buffer.from([0]), Buffer.from(f, "utf8")])]);
}

function signPlugin(code, keyPem) {
  const meta = header(code);
  for (const k of ["name", "version", "author"]) if (!meta[k]) throw new Error(`Add a "// @${k} ..." line at the top of the plugin.`);
  const p = { format: 1, name: meta.name, version: meta.version, author: meta.author, description: meta.description ?? "", grant: meta.grant ?? "", code, signature: "" };
  p.signature = sign(null, message(p), createPrivateKey(keyPem)).toString("base64");
  return p;
}

const publicKeyOf = (keyPem) => b64(createPublicKey(createPrivateKey(keyPem)).export({ format: "jwk" }).x);

const [cmd, a, b] = process.argv.slice(2);
{
  if (cmd === "keygen") {
    const out = a ?? DEFAULT_KEY;
    if (existsSync(out)) {
      console.log(`Using your existing key: ${out}`);
    } else {
      mkdirSync(dirname(out), { recursive: true });
      const { privateKey } = generateKeyPairSync("ed25519");
      writeFileSync(out, privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
      console.log(`Private key: ${out} (keep it secret and backed up; never commit or share it)`);
    }
    const pub = publicKeyOf(readFileSync(out));
    const listed = readFileSync(KEYS_FILE, "utf8").split(/\r?\n/).map((l) => l.trim());
    if (!listed.includes(pub)) appendFileSync(KEYS_FILE, `${pub}\n`);
    console.log(`Public key ${pub} is in core/plugin-keys.txt.`);
    console.log("Build Siakap (npm run tauri build, or commit and push for the release build) and it trusts plugins you sign.");
  } else if (cmd === "sign" && a) {
    const key = readFileSync(b ?? DEFAULT_KEY);
    let p;
    try {
      p = signPlugin(readFileSync(a, "utf8"), key);
    } catch (e) {
      die(e.message);
    }
    const out = join(dirname(a), `${p.name.replace(/[^A-Za-z0-9._-]+/g, "-")}.siakap-plugin`);
    writeFileSync(out, JSON.stringify(p, null, 2));
    console.log(`Signed ${p.name} ${p.version}: ${out}`);
    console.log(`Signer: ${publicKeyOf(key)}`);
  } else {
    die(`Usage:\n  node scripts/${basename(process.argv[1])} keygen [key.pem]\n  node scripts/${basename(process.argv[1])} sign plugin.js [key.pem]`);
  }
}

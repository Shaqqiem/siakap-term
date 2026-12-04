#!/usr/bin/env node
// Sign Siakap plugins so coworkers can install them without the admin password.
//
//   node scripts/plugin-sign.mjs keygen [key.pem]
//       Makes a signing key. Keep key.pem private (never commit or share it).
//       Prints the public key: that one line goes into TRUSTED_KEYS in
//       core/src/plugin_sign.rs, and needs a new Siakap release.
//
//   node scripts/plugin-sign.mjs sign plugin.js [key.pem]
//       Writes <name>.siakap-plugin next to plugin.js. plugin.js starts with
//       header lines like a userscript:
//         // @name        Force attach
//         // @version     1.0
//         // @author      IT team
//         // @description Adds a button that attaches the security key
//
// The signed message must match `message()` in core/src/plugin_sign.rs.

import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const die = (m) => {
  console.error(m);
  process.exit(1);
};

const b64 = (b64url) => Buffer.from(b64url, "base64url").toString("base64");

function header(code) {
  const meta = {};
  for (const m of code.matchAll(/^\s*\/\/\s*@(name|version|author|description)\s+(.+?)\s*$/gm)) meta[m[1]] ??= m[2];
  return meta;
}

function message(p) {
  const fields = [p.name, p.version, p.author, p.description, p.code];
  if (fields.some((f) => f.includes("\0"))) throw new Error("A field contains a NUL character.");
  return Buffer.concat([Buffer.from("siakap-plugin-v1"), ...fields.flatMap((f) => [Buffer.from([0]), Buffer.from(f, "utf8")])]);
}

function signPlugin(code, keyPem) {
  const meta = header(code);
  for (const k of ["name", "version", "author"]) if (!meta[k]) throw new Error(`Add a "// @${k} ..." line at the top of the plugin.`);
  const p = { format: 1, name: meta.name, version: meta.version, author: meta.author, description: meta.description ?? "", code, signature: "" };
  p.signature = sign(null, message(p), createPrivateKey(keyPem)).toString("base64");
  return p;
}

const publicKeyOf = (keyPem) => b64(createPublicKey(createPrivateKey(keyPem)).export({ format: "jwk" }).x);

const [cmd, a, b] = process.argv.slice(2);
{
  if (cmd === "keygen") {
    const out = a ?? "siakap-plugin-key.pem";
    if (existsSync(out)) die(`${out} already exists; not overwriting it.`);
    const { privateKey } = generateKeyPairSync("ed25519");
    writeFileSync(out, privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
    console.log(`Private key: ${out} (keep it secret, back it up)`);
    console.log(`Public key (send this to whoever builds Siakap):\n${publicKeyOf(readFileSync(out))}`);
  } else if (cmd === "sign" && a) {
    const key = readFileSync(b ?? "siakap-plugin-key.pem");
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

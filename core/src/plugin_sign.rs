//! Plugin files for installing team plugins without the admin password.
//!
//! - A plain `.js` file with userscript-style `// @name`, `@version`, `@author`,
//!   `@description` lines installs as a *limited* plugin (sandboxed frame).
//! - A `.siakap-plugin` file is JSON; `signature` is Ed25519 over [`message`],
//!   made with `scripts/plugin-sign.mjs`. `"grant": "full"` (from `// @grant
//!   full`) runs in the app window with full access and needs a signature by a
//!   key built into the app (`core/plugin-keys.txt`).

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};

use crate::error::{CoreError, Result};
use crate::model::MAX_PLUGIN_CODE;

/// Public keys (base64, 32 bytes, one per line; `#` starts a comment) of the
/// people allowed to sign plugins. `node scripts/plugin-sign.mjs keygen` adds
/// yours, and the next build trusts it.
/// shortcut: built in, so adding a signer needs a new build; move to a signed
/// key list if signers change often.
const TRUSTED_KEYS: &str = include_str!("../plugin-keys.txt");

fn listed_keys() -> impl Iterator<Item = &'static str> {
    TRUSTED_KEYS.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#'))
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignedPlugin {
    pub format: u32,
    pub name: String,
    pub version: String,
    pub author: String,
    #[serde(default)]
    pub description: String,
    /// "full" or empty (limited).
    #[serde(default)]
    pub grant: String,
    pub code: String,
    /// Empty for an unsigned (limited only) plugin.
    #[serde(default)]
    pub signature: String,
}

pub const GRANT_FULL: &str = "full";

/// What is signed: a fixed prefix, then each field, separated by NUL (which
/// no field may contain, so the split is unambiguous).
pub fn message(p: &SignedPlugin) -> Result<Vec<u8>> {
    let fields = [&p.name, &p.version, &p.author, &p.description, &p.grant, &p.code];
    if fields.iter().any(|f| f.contains('\0')) {
        return Err(CoreError::invalid("The plugin file is damaged."));
    }
    let mut m = b"siakap-plugin-v1".to_vec();
    for f in fields {
        m.push(0);
        m.extend_from_slice(f.as_bytes());
    }
    Ok(m)
}

fn key_bytes(b64: &str) -> Option<[u8; 32]> {
    B64.decode(b64.trim()).ok()?.try_into().ok()
}

/// The built-in signers, plus (debug builds only) a test key from the environment.
pub fn trusted_keys() -> Vec<[u8; 32]> {
    let mut v: Vec<[u8; 32]> = listed_keys().filter_map(key_bytes).collect();
    if cfg!(debug_assertions) {
        if let Some(k) = std::env::var("SIAKAP_TEST_PLUGIN_KEY").ok().and_then(|k| key_bytes(&k)) {
            v.push(k);
        }
    }
    v
}

/// Read a plugin file (`.siakap-plugin` JSON, or a plain `.js` with header
/// lines) and check its fields, plus its signature against `keys` when it asks
/// for full access or carries one.
pub fn parse_and_verify(text: &str, keys: &[[u8; 32]]) -> Result<SignedPlugin> {
    if text.len() > MAX_PLUGIN_CODE + 64 * 1024 {
        return Err(CoreError::invalid("The plugin file is too large."));
    }
    let p = if text.trim_start().starts_with('{') {
        let p: SignedPlugin = serde_json::from_str(text).map_err(|_| CoreError::invalid("This isn't a Siakap plugin file."))?;
        if p.format != 1 {
            return Err(CoreError::invalid("This plugin file needs a newer Siakap."));
        }
        p
    } else {
        from_js(text)
    };
    check(p, keys)
}

/// Check a plugin (fresh from a file, or round-tripped through the web view).
pub fn check(p: SignedPlugin, keys: &[[u8; 32]]) -> Result<SignedPlugin> {
    check_fields(&p)?;
    if p.grant != GRANT_FULL && !p.grant.is_empty() {
        return Err(CoreError::invalid("The plugin asks for an access level this Siakap doesn't know."));
    }
    if p.grant == GRANT_FULL && p.signature.is_empty() {
        return Err(CoreError::invalid("This plugin asks for full access, so it must be signed by your team. It was not installed."));
    }
    if !p.signature.is_empty() {
        verify(&p, keys)?;
    }
    Ok(p)
}

/// A plain plugin script: metadata from `// @key value` lines (first wins).
fn from_js(code: &str) -> SignedPlugin {
    let mut p = SignedPlugin { format: 1, name: String::new(), version: String::new(), author: String::new(), description: String::new(), grant: String::new(), code: code.to_owned(), signature: String::new() };
    for line in code.lines() {
        let Some(rest) = line.trim().strip_prefix("//").map(str::trim_start).and_then(|l| l.strip_prefix('@')) else { continue };
        let (key, value) = rest.split_once(char::is_whitespace).map_or((rest, ""), |(k, v)| (k, v.trim()));
        let slot = match key {
            "name" => &mut p.name,
            "version" => &mut p.version,
            "author" => &mut p.author,
            "description" => &mut p.description,
            "grant" => &mut p.grant,
            _ => continue,
        };
        if slot.is_empty() {
            *slot = value.to_owned();
        }
    }
    p
}

fn check_fields(p: &SignedPlugin) -> Result<()> {
    let short = |s: &str, max: usize| !s.trim().is_empty() && s.chars().count() <= max && !s.chars().any(char::is_control);
    if !short(&p.name, 64) || !short(&p.version, 32) || !short(&p.author, 64) {
        return Err(CoreError::invalid("The plugin file has a missing or invalid name, version or author."));
    }
    if p.description.chars().count() > 500 || p.description.chars().any(|c| c.is_control() && c != '\n') {
        return Err(CoreError::invalid("The plugin's description is invalid."));
    }
    if p.code.len() > MAX_PLUGIN_CODE {
        return Err(CoreError::invalid("A plugin can be at most 512 KB."));
    }
    Ok(())
}

/// Is the signature made by one of `keys`?
pub fn verify(p: &SignedPlugin, keys: &[[u8; 32]]) -> Result<()> {
    if keys.is_empty() {
        return Err(CoreError::invalid("This copy of Siakap doesn't trust any plugin signer yet, so it can't install plugin files."));
    }
    let sig: [u8; 64] = B64
        .decode(p.signature.trim())
        .ok()
        .and_then(|b| b.try_into().ok())
        .ok_or_else(|| CoreError::invalid("The plugin file's signature is missing or damaged."))?;
    let sig = Signature::from_bytes(&sig);
    let msg = message(p)?;
    let ok = keys.iter().any(|k| VerifyingKey::from_bytes(k).is_ok_and(|vk| vk.verify_strict(&msg, &sig).is_ok()));
    if ok {
        Ok(())
    } else {
        Err(CoreError::invalid("This plugin isn't signed by your team, or it was changed after signing. It was not installed."))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // A fixed test key pair (never trusted by release builds).
    fn signing() -> ed25519_dalek::SigningKey {
        ed25519_dalek::SigningKey::from_bytes(&[7u8; 32])
    }
    fn signed(code: &str) -> (String, [u8; 32]) {
        use ed25519_dalek::Signer;
        let sk = signing();
        let mut p = SignedPlugin {
            format: 1,
            name: "Force attach".into(),
            version: "1.0".into(),
            author: "IT".into(),
            description: "Adds a button".into(),
            grant: GRANT_FULL.into(),
            code: code.into(),
            signature: String::new(),
        };
        p.signature = B64.encode(sk.sign(&message(&p).unwrap()).to_bytes());
        (serde_json::to_string(&p).unwrap(), sk.verifying_key().to_bytes())
    }

    #[test]
    fn signed_files_install_and_changed_ones_are_refused() {
        let (text, key) = signed("siakap.toast('hi')");
        let p = parse_and_verify(&text, &[key]).unwrap();
        assert_eq!(p.name, "Force attach");
        // Changing the code, or any other field, breaks the signature.
        for (from, to) in [("toast('hi')", "toast('ha')"), ("\"IT\"", "\"Mallory\""), ("Adds a button", "Adds a buttons")] {
            let bad = text.replace(from, to);
            assert_ne!(bad, text);
            assert!(parse_and_verify(&bad, &[key]).is_err(), "{to}");
        }
        // Another key, or none at all, is refused.
        assert!(parse_and_verify(&text, &[[9u8; 32]]).is_err());
        assert!(parse_and_verify(&text, &[]).is_err());
        // Junk and wrong formats.
        assert!(parse_and_verify("{", &[key]).is_err());
        assert!(parse_and_verify(&text.replace("\"format\":1", "\"format\":2"), &[key]).is_err());
    }

    #[test]
    fn fields_cannot_shift_across_the_separator() {
        let mut p = SignedPlugin { format: 1, name: "a\0b".into(), version: "1".into(), author: "x".into(), description: String::new(), grant: String::new(), code: String::new(), signature: String::new() };
        assert!(message(&p).is_err());
        p.name = "a".into();
        assert!(message(&p).is_ok());
    }

    #[test]
    fn unsigned_plugins_are_limited_only() {
        let js = "// @name Hello\n// @version 1.0\n// @author Me\nsiakap.toast('hi')";
        let p = parse_and_verify(js, &[]).unwrap();
        assert_eq!((p.name.as_str(), p.version.as_str(), p.author.as_str(), p.grant.as_str()), ("Hello", "1.0", "Me", ""));
        // Asking for full access without a signature is refused, as is an unknown level.
        assert!(parse_and_verify(&format!("// @grant full\n{js}"), &[[1u8; 32]]).is_err());
        assert!(parse_and_verify(&format!("// @grant root\n{js}"), &[]).is_err());
        // Missing metadata.
        assert!(parse_and_verify("siakap.toast('hi')", &[]).is_err());
        // Turning a signed full plugin limited (or back) breaks its signature.
        let (text, key) = signed("x");
        assert!(parse_and_verify(&text.replace("\"grant\":\"full\"", "\"grant\":\"\""), &[key]).is_err());
        let unsigned = text.replace("\"grant\":\"full\"", "\"grant\":\"\"");
        let unsigned = unsigned.split("\"signature\"").next().unwrap().trim_end_matches(',').to_owned() + "}";
        assert_eq!(parse_and_verify(&unsigned, &[key]).unwrap().grant, "");
    }

    #[test]
    fn release_builds_trust_only_listed_keys() {
        // A mistyped line in plugin-keys.txt fails the build's tests instead of being skipped.
        assert!(listed_keys().all(|k| key_bytes(k).is_some()));
    }
}

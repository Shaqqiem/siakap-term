//! Signed plugin files (`.siakap-plugin`) for installing team plugins without
//! the admin password. The file is JSON; `signature` is Ed25519 over
//! [`message`], made with `scripts/plugin-sign.mjs`. Only keys built into the
//! app ([`TRUSTED_KEYS`]) are accepted.

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};

use crate::error::{CoreError, Result};
use crate::model::MAX_PLUGIN_CODE;

/// Public keys (base64, 32 bytes) of the people allowed to sign plugins.
/// shortcut: built in, so adding a signer needs a new release; move to a
/// signed key list if signers change often.
pub const TRUSTED_KEYS: &[&str] = &[];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignedPlugin {
    pub format: u32,
    pub name: String,
    pub version: String,
    pub author: String,
    #[serde(default)]
    pub description: String,
    pub code: String,
    pub signature: String,
}

/// What is signed: a fixed prefix, then each field, separated by NUL (which
/// no field may contain, so the split is unambiguous).
pub fn message(p: &SignedPlugin) -> Result<Vec<u8>> {
    let fields = [&p.name, &p.version, &p.author, &p.description, &p.code];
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
    let mut v: Vec<[u8; 32]> = TRUSTED_KEYS.iter().filter_map(|k| key_bytes(k)).collect();
    if cfg!(debug_assertions) {
        if let Some(k) = std::env::var("SIAKAP_TEST_PLUGIN_KEY").ok().and_then(|k| key_bytes(&k)) {
            v.push(k);
        }
    }
    v
}

/// Read a plugin file and check its fields and signature against `keys`.
pub fn parse_and_verify(text: &str, keys: &[[u8; 32]]) -> Result<SignedPlugin> {
    if text.len() > MAX_PLUGIN_CODE + 64 * 1024 {
        return Err(CoreError::invalid("The plugin file is too large."));
    }
    let p: SignedPlugin = serde_json::from_str(text).map_err(|_| CoreError::invalid("This isn't a Siakap plugin file."))?;
    if p.format != 1 {
        return Err(CoreError::invalid("This plugin file needs a newer Siakap."));
    }
    check_fields(&p)?;
    verify(&p, keys)?;
    Ok(p)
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
        let mut p = SignedPlugin { format: 1, name: "a\0b".into(), version: "1".into(), author: "x".into(), description: String::new(), code: String::new(), signature: String::new() };
        assert!(message(&p).is_err());
        p.name = "a".into();
        assert!(message(&p).is_ok());
    }

    #[test]
    fn release_builds_trust_only_listed_keys() {
        assert!(TRUSTED_KEYS.iter().all(|k| key_bytes(k).is_some()));
    }
}

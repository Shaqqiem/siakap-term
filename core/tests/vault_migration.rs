//! Independently generated synthetic v0.11.6-format vaults. These fixtures
//! contain only public test data, never real credentials or a user's vault.
//! They exercise the actual current reader/writer, not a replacement crypto path.

use std::fs;

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use siakap_core::backup::{self, Scope};
use siakap_core::model::{SessionKind, StartupAction, VaultData, Workspace, WorkspaceNode};
use siakap_core::vault::Vault;

const PASSWORD_FIXTURE: &[u8] = include_bytes!("fixtures/legacy-0.11.6-password.json");
const DEVICE_FIXTURE: &[u8] = include_bytes!("fixtures/legacy-0.11.6-device.json");
const DEVICE_KEY: &str = include_str!("fixtures/legacy-0.11.6-device-key.b64");
const PASSWORD: &str = "siakap public fixture password";
const SESSION_PASSWORD: &str = "synthetic-session-password-not-a-real-secret";
const TOKEN: &str = "synthetic-updater-token-not-a-real-secret";

fn check_legacy_data(data: &VaultData, passwordless: bool) {
    assert_eq!(data.passwordless, passwordless);
    assert_eq!(data.sessions.len(), 4);
    let router = data.sessions.iter().find(|s| s.id == "fixture-ssh").unwrap();
    assert_eq!(router.host, "router.example.invalid");
    assert_eq!(router.jump_session.as_deref(), Some("fixture-jump"));
    assert_eq!(router.post_connect_macro.as_deref(), Some("fixture-macro"));
    assert_eq!(router.startup_script, "show version");
    assert!(router.startup_enabled);
    assert_eq!(router.forwards.len(), 1);
    assert_eq!(router.forwards[0].bind_port, 12222);
    assert_eq!(data.sessions[2].kind, SessionKind::Local);
    assert_eq!(data.sessions[2].shell, "pwsh");
    assert_eq!(data.sessions[3].kind, SessionKind::Serial);
    assert_eq!(data.sessions[3].serial.port, "COM42");
    assert_eq!(data.sessions[3].serial.baud, 115200);
    assert_eq!(data.folders, ["Test"]);
    assert_eq!(data.macro_folders, ["Checks"]);
    assert_eq!(data.macros.len(), 1);
    assert_eq!(data.macros[0].script, "show interfaces {{port}}");
    assert_eq!(data.macros[0].parameter_defaults["port"], "1");
    assert!(data.macros[0].edit_before_run);
    assert_eq!(data.known_hosts.len(), 1);
    assert_eq!(data.known_hosts[0].host, "router.example.invalid");
    assert!(data.known_hosts[0].fingerprint.starts_with("SHA256:"));
    assert_eq!(data.settings.font_size, 17);
    assert_eq!(data.settings.scrollback, 12345);
    assert_eq!(data.settings.ui_scale, 125);
    assert_eq!(data.settings.startup_action, StartupAction::Nothing);
    assert_eq!(data.settings.keybindings["newTab"], "Alt+T");
    assert_eq!(data.settings.custom_themes[0].name, "Fixture theme");
    assert_eq!(data.settings.custom_themes[0].ui["panel"], "#202830");
    assert!(data.secrets["fixture-ssh"].password.as_deref() == Some(SESSION_PASSWORD));
    assert!(data.github_token.as_deref() == Some(TOKEN));
    let redacted = serde_json::to_string(&data.redacted_sessions()).unwrap();
    assert!(!redacted.contains(SESSION_PASSWORD));
    assert!(!redacted.contains(TOKEN));
    assert!(redacted.contains("\"hasPassword\":true"));
}

fn check_new_defaults(data: &VaultData) {
    assert!(data.workspaces.is_empty());
    assert!(data
        .sessions
        .iter()
        .all(|s| !s.favorite && s.tags.is_empty() && s.environment.is_empty() && s.color.is_empty()));
}

#[allow(clippy::result_large_err)]
fn add_metadata(data: &mut VaultData) -> siakap_core::Result<()> {
    let session = data.sessions.iter_mut().find(|s| s.id == "fixture-ssh").unwrap();
    session.favorite = true;
    session.tags = vec!["Network".into()];
    session.environment = "Lab".into();
    session.color = "blue".into();
    session.validate_organization()?;
    let root = WorkspaceNode::Split {
        dir: "h".into(),
        ratio: 0.4,
        a: Box::new(WorkspaceNode::Leaf { session: Some(session.id.clone()), shell: None }),
        b: Box::new(WorkspaceNode::Leaf { session: Some("fixture-local".into()), shell: None }),
    };
    assert_eq!(root.validate(0)?, 2);
    data.workspaces.push(Workspace { id: "fixture-workspace".into(), name: "Fixture layout".into(), root, tabs: Vec::new() });
    Ok(())
}

fn check_new_metadata(data: &VaultData) {
    let session = data.sessions.iter().find(|s| s.id == "fixture-ssh").unwrap();
    assert!(session.favorite);
    assert_eq!(session.tags, ["Network"]);
    assert_eq!(session.environment, "Lab");
    assert_eq!(session.color, "blue");
    assert_eq!(data.workspaces.len(), 1);
    assert_eq!(data.workspaces[0].name, "Fixture layout");
    assert_eq!(data.workspaces[0].root.validate(0).unwrap(), 2);
    match &data.workspaces[0].root {
        WorkspaceNode::Split { dir, ratio, a, b } => {
            assert_eq!(dir, "h");
            assert_eq!(*ratio, 0.4);
            assert!(matches!(a.as_ref(), WorkspaceNode::Leaf { session, .. } if session.as_deref() == Some("fixture-ssh")));
            assert!(
                matches!(b.as_ref(), WorkspaceNode::Leaf { session, .. } if session.as_deref() == Some("fixture-local"))
            );
        }
        _ => panic!("workspace split missing"),
    }
}

#[test]
fn legacy_password_vault_upgrades_and_reopens() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("vault.json");
    fs::write(&path, PASSWORD_FIXTURE).unwrap();
    let mut vault = Vault::new(&path);
    assert!(vault.unlock("incorrect fixture password").is_err());
    assert!(!vault.is_unlocked());
    vault.unlock(PASSWORD).unwrap();
    check_legacy_data(vault.data().unwrap(), false);
    check_new_defaults(vault.data().unwrap());
    // Unlocking old data must not itself rewrite the file.
    assert!(fs::read(&path).unwrap() == PASSWORD_FIXTURE);
    vault.update(add_metadata).unwrap();
    vault.lock();
    let raw = fs::read_to_string(&path).unwrap();
    assert!(!raw.contains(SESSION_PASSWORD) && !raw.contains(TOKEN));
    assert!(!raw.contains("Fixture layout") && !raw.contains("router.example.invalid"));
    assert!(!vault.is_unlocked());
    let mut reopened = Vault::new(&path);
    reopened.unlock(PASSWORD).unwrap();
    check_legacy_data(reopened.data().unwrap(), false);
    check_new_metadata(reopened.data().unwrap());
}

#[test]
fn legacy_passwordless_vault_reopens_using_synthetic_device_key() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("vault.json");
    fs::write(&path, DEVICE_FIXTURE).unwrap();
    let key = zeroize::Zeroizing::new(B64.decode(DEVICE_KEY.trim()).unwrap());
    let mut vault = Vault::new(&path);
    let mut wrong_key = key.clone();
    wrong_key[47] ^= 1;
    assert!(vault.unlock_with_device_key(&wrong_key).is_err());
    assert!(!vault.is_unlocked());
    vault.unlock_with_device_key(&key).unwrap();
    check_legacy_data(vault.data().unwrap(), true);
    check_new_defaults(vault.data().unwrap());
    assert!(fs::read(&path).unwrap() == DEVICE_FIXTURE);
    vault.update(add_metadata).unwrap();
    vault.lock();
    vault.unlock_with_device_key(&key).unwrap();
    check_legacy_data(vault.data().unwrap(), true);
    check_new_metadata(vault.data().unwrap());
    // Windows DPAPI remember.json itself is a separate native integration test.
}

#[test]
fn legacy_backup_export_keeps_format_and_excludes_credentials_and_new_metadata() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("vault.json");
    fs::write(&path, PASSWORD_FIXTURE).unwrap();
    let mut vault = Vault::new(&path);
    vault.unlock(PASSWORD).unwrap();
    vault.update(add_metadata).unwrap();
    let backup = backup::export(vault.data().unwrap(), Scope::All);
    assert_eq!(backup["format"], "tabby-personal-sidebar");
    assert_eq!(backup["version"], 1);
    assert!(backup.get("workspaces").is_none());
    let text = serde_json::to_string(&backup).unwrap();
    for excluded in [SESSION_PASSWORD, TOKEN, "\"favorite\"", "\"environment\"", "Fixture layout"] {
        assert!(!text.contains(excluded));
    }
    let mut imported = VaultData::default();
    let report = backup::import(&text, &mut imported).unwrap();
    assert_eq!(report.sessions, 4);
    assert_eq!(report.macros, 1);
    assert!(imported.secrets.is_empty());
    assert!(imported.github_token.is_none());
    let router = imported.sessions.iter().find(|s| s.name == "Test router").unwrap();
    assert!(!router.startup_enabled);
    assert!(router.jump_session.is_some());
    assert_eq!(router.forwards.len(), 1);
    check_new_defaults(&imported);
}

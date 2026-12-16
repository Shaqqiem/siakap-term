// Errors carry host-key details for the UI; they are cold-path, so size is fine.
#![allow(clippy::result_large_err)]

//! Thin Tauri layer: state + `#[tauri::command]`s over `siakap-core`.

mod commands;
mod state;
mod updater;

use std::time::Duration;

use tauri::{Emitter, Manager};

/// URLs the web view may load: the bundled app (and the Vite dev server in debug builds).
fn allowed_url(url: &tauri::Url) -> bool {
    match url.scheme() {
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" => match url.host_str() {
            Some("tauri.localhost") | Some("ipc.localhost") => true,
            Some("localhost") => cfg!(debug_assertions) && url.port() == Some(1420),
            _ => false,
        },
        // about:srcdoc: limited plugins' sandboxed frames (see src/plugins.ts).
        "about" => url.as_str() == "about:blank" || url.as_str() == "about:srcdoc",
        _ => false,
    }
}

/// Keeps every web view on the app's own bundled pages: no navigating to
/// remote sites, ever (links in terminal output included).
pub(crate) fn nav_guard() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::<tauri::Wry>::new("siakap-nav-guard").on_navigation(|_, url| allowed_url(url)).build()
}

/// The last few internal crash messages (for "Report a problem"; memory only).
pub static PANICS: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());
/// Where crash messages are kept: release builds stop on a panic, so a crash
/// is only seen in "Report a problem" after the next start.
pub static CRASH_LOG: std::sync::OnceLock<std::path::PathBuf> = std::sync::OnceLock::new();

/// Crash messages from earlier runs (newest last, at most 20).
pub fn earlier_crashes() -> Vec<String> {
    CRASH_LOG
        .get()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .map(|t| t.lines().rev().take(20).filter_map(safe_crash_line).collect::<Vec<_>>().into_iter().rev().collect())
        .unwrap_or_default()
}

/// "Internal panic at model.rs:723": where in Siakap's code, never the panic
/// message (which can hold a host name, path or other text you typed).
fn panic_record(file: Option<&str>, line: Option<u32>) -> String {
    let name = file.map(|f| f.rsplit(['/', '\\']).next().unwrap_or("")).unwrap_or("");
    match (is_source_name(name), line) {
        (true, Some(l)) => format!("Internal panic at {name}:{l}"),
        _ => "Internal panic".into(),
    }
}

fn is_source_name(name: &str) -> bool {
    (1..=64).contains(&name.len())
        && name.ends_with(".rs")
        && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'.' || b == b'-')
}

// Only accept the fixed record format; never export arbitrary log contents.
fn safe_crash_line(line: &str) -> Option<String> {
    let (stamp, event) = line.split_once(' ')?;
    if stamp.is_empty() || !stamp.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let stamp = stamp.parse::<u64>().ok()?;
    if event == "Internal panic" {
        return Some(format!("{stamp} Internal panic"));
    }
    let (name, l) = event.strip_prefix("Internal panic at ")?.rsplit_once(':')?;
    let l: u32 = l.parse().ok()?;
    is_source_name(name).then(|| format!("{stamp} Internal panic at {name}:{l}"))
}

#[cfg(test)]
mod crash_tests {
    use super::safe_crash_line;

    #[test]
    fn rejects_private_payloads() {
        assert_eq!(safe_crash_line("123 Internal panic").as_deref(), Some("123 Internal panic"));
        assert!(safe_crash_line("123 password=secret host=router.example").is_none());
        assert!(safe_crash_line("123 Internal panic secret").is_none());
        assert!(safe_crash_line("user Internal panic").is_none());
        assert_eq!(
            safe_crash_line("9 Internal panic at model.rs:723").as_deref(),
            Some("9 Internal panic at model.rs:723")
        );
        assert!(safe_crash_line("9 Internal panic at my secret.rs:1").is_none());
        assert!(safe_crash_line("9 Internal panic at model.rs:x").is_none());
        assert!(safe_crash_line("9 Internal panic at model.txt:3").is_none());
    }

    #[test]
    fn panic_records_keep_only_the_code_location() {
        use super::panic_record;
        assert_eq!(panic_record(Some("core/src/model.rs"), Some(723)), "Internal panic at model.rs:723");
        assert_eq!(panic_record(Some("C:\\b\\src\\tabs.rs"), Some(5)), "Internal panic at tabs.rs:5");
        assert_eq!(panic_record(None, None), "Internal panic");
        assert_eq!(panic_record(Some("weird name.rs"), Some(1)), "Internal panic");
    }
}

pub fn run() {
    let context = tauri::generate_context!();
    // Started by an update to show the animation while the installer runs.
    if let Some(args) = updater::HelperArgs::from_env() {
        updater::run(args, context);
        return;
    }
    std::panic::set_hook(Box::new(|info| {
        // Panic messages can contain private data, so only where it happened
        // is kept (and the default hook, which prints the message, isn't called).
        let line = panic_record(info.location().map(|l| l.file()), info.location().map(|l| l.line()));
        if let Some(path) = CRASH_LOG.get() {
            use std::io::Write;
            let stamp =
                std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
            if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
                let _ = writeln!(f, "{stamp} {line}");
            }
        }
        if let Ok(mut p) = PANICS.lock() {
            p.push(line);
            let n = p.len();
            if n > 20 {
                p.drain(..n - 20);
            }
        }
    }));
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(nav_guard())
        // In-house plugins (see commands::plugin_code). CORS only so the app's own
        // window sees a plugin's real error messages (cross-origin errors are hidden).
        .register_uri_scheme_protocol("siakapplugin", |ctx, req| {
            use tauri::Manager;
            let st = ctx.app_handle().state::<state::AppState>();
            let r = tauri::http::Response::builder().header("Cache-Control", "no-store").header("Access-Control-Allow-Origin", "*");
            match commands::plugin_file(&st, req.uri().path()) {
                Some((kind, body)) => r.header("Content-Type", kind).body(body),
                None => r.status(404).body(Vec::new()),
            }
            .unwrap_or_default()
        })
        .on_window_event(|window, event| {
            // Files dropped onto the window are chosen by the user in the OS, so
            // they may be uploaded: grant them here, outside the web view's reach.
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                window.state::<state::AppState>().grant(paths.iter().cloned());
            }
        })
        .setup(|app| {
            // The main window is made here, not from the config on its own, so
            // the update helper (same program) can start without it.
            let main = app
                .config()
                .app
                .windows
                .iter()
                .find(|w| w.label == "main")
                .cloned()
                .ok_or("no main window in the config")?;
            tauri::WebviewWindowBuilder::from_config(app.handle(), &main)?.build()?;
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let crashes = dir.join("crashes-v2.log");
            if std::fs::metadata(&crashes).is_ok_and(|m| m.len() > 64 * 1024) {
                let keep = std::fs::read_to_string(&crashes).unwrap_or_default();
                let tail: Vec<String> = keep.lines().rev().take(20).filter_map(safe_crash_line).collect();
                let _ = std::fs::write(&crashes, tail.into_iter().rev().map(|l| format!("{l}\n")).collect::<String>());
            }
            let _ = CRASH_LOG.set(crashes);
            app.manage(state::AppState::new(dir.join("vault.json")));

            // Security key notices: plugged in, removed, moved to WSL and back.
            // Looks every 2 s, locally only. Nothing is shown while locked.
            let handle = app.handle().clone();
            std::thread::Builder::new().name("key-watch".into()).spawn(move || {
                // Wall-clock time jumps forward while the computer sleeps: that's how a
                // wake-up is noticed (the loop itself only sleeps 2 s).
                let mut last_tick = std::time::SystemTime::now();
                let mut last_presence = None;
                loop {
                    let now = std::time::SystemTime::now();
                    if now.duration_since(last_tick).is_ok_and(|d| d > Duration::from_secs(30)) {
                        let h = handle.clone();
                        // Let Windows and WSL re-detect USB first.
                        std::thread::spawn(move || {
                            std::thread::sleep(Duration::from_secs(10));
                            commands::check_after_wake(&h);
                        });
                    }
                    last_tick = now;
                    let st = handle.state::<state::AppState>();
                    let (events, presence) = {
                        let mut w = st.key_watch.lock().unwrap_or_else(|e| e.into_inner());
                        let ev = w.poll();
                        (ev, w.presence())
                    };
                    // The Key button's colour follows this, whatever the notice settings.
                    if presence != last_presence {
                        last_presence = presence;
                        let _ = handle.emit("security-key-presence", presence);
                    }
                    if !events.is_empty() {
                        if let Some((true, system)) = commands::notice_settings(&st) {
                            for ev in events {
                                if system {
                                    commands::system_notify(&handle, ev.title(), &ev.text());
                                }
                                let _ = handle.emit(
                                    "security-key",
                                    serde_json::json!({ "event": ev, "title": ev.title(), "text": ev.text() }),
                                );
                            }
                        }
                    }
                    std::thread::sleep(Duration::from_secs(2));
                }
            })?;

            // "Touch your security key" for a key attached to WSL.
            let handle = app.handle().clone();
            std::thread::Builder::new().name("touch-watch".into()).spawn(move || commands::touch_watch_loop(handle))?;

            // Auto-lock watchdog. Activity is reported by the UI (keyboard and
            // mouse input), never by terminal output.
            let handle = app.handle().clone();
            std::thread::Builder::new().name("auto-lock".into()).spawn(move || loop {
                std::thread::sleep(Duration::from_secs(10));
                let st = handle.state::<state::AppState>();
                if st.auto_lock_due() {
                    st.lock_vault();
                    let _ = handle.emit("vault-locked", "idle");
                }
            })?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::vault_status,
            commands::vault_create,
            commands::vault_unlock,
            commands::vault_lock,
            commands::vault_unlock_remembered,
            commands::vault_set_remember,
            commands::vault_create_passwordless,
            commands::vault_set_master_password,
            commands::vault_change_password,
            commands::touch,
            commands::workspaces_list,
            commands::workspace_save,
            commands::workspace_delete,
            commands::sessions_list,
            commands::session_save,
            commands::session_delete,
            commands::sessions_delete_many,
            commands::sessions_enable_startup,
            commands::sessions_set_password,
            commands::plugin_run,
            commands::folders_save,
            commands::macros_list,
            commands::macro_save,
            commands::macro_delete,
            commands::macros_delete_many,
            commands::macros_set_review,
            commands::macro_render,
            commands::macro_duplicate,
            commands::macro_move,
            commands::macro_folder_save,
            commands::backup_export_file,
            commands::backup_import_file,
            commands::settings_get,
            commands::settings_save,
            commands::known_hosts_list,
            commands::known_host_remove,
            commands::trust_host_key,
            commands::shells_list,
            commands::term_open_local,
            commands::term_open_ssh,
            commands::term_open_ssh_quick,
            commands::term_write,
            commands::term_resize,
            commands::term_close,
            commands::serial_ports_list,
            commands::pick_files,
            commands::pick_save,
            commands::pick_folder,
            #[cfg(debug_assertions)]
            commands::debug_grant_path,
            commands::term_open_serial,
            commands::term_serial_break,
            commands::sftp_home,
            commands::sftp_list,
            commands::term_rtt,
            commands::sftp_mkdir,
            commands::sftp_rename,
            commands::sftp_remove,
            commands::sftp_download,
            commands::sftp_upload,
            commands::sftp_download_tree,
            commands::sftp_remove_tree,
            commands::sftp_cancel,
            commands::fonts_list,
            commands::update_check,
            commands::diag_info,
            commands::wallpaper_pick,
            commands::wallpaper_get,
            commands::wallpaper_clear,
            commands::window_backdrop,
            commands::window_snap_layouts,
            commands::admin_check,
            commands::ssh_prompt_answer,
            commands::update_download,
            commands::update_install,
            commands::update_token_status,
            commands::update_token_set,
            commands::open_release_page,
            commands::term_log_start,
            commands::term_log_auto,
            commands::term_log_stop,
            commands::log_folder_pick,
            commands::save_text_file,
            commands::theme_read_file,
            commands::clipboard_read,
            commands::clipboard_write,
            commands::security_key_state,
            commands::security_key_action,
            commands::plugins_list,
            commands::plugins_set_on,
            commands::plugin_save,
            commands::plugin_delete,
            commands::plugin_set_enabled,
            commands::plugin_read_file,
            commands::plugin_install_signed,
            commands::plugin_sources_list,
            commands::plugin_source_add,
            commands::plugin_source_remove,
            commands::plugin_source_set_token,
            commands::plugin_market_list,
            commands::plugin_market_get,
            commands::security_key_wsl_check,
            commands::security_key_available,
            commands::security_key_presence,
            commands::security_key_reattach,
            #[cfg(debug_assertions)]
            commands::debug_simulate_wake,
            commands::notify_test,
        ])
        .run(context)
        .expect("error while running Siakap Terminal");
}

#[cfg(test)]
mod tests {
    use super::allowed_url;

    #[test]
    fn navigation_is_limited_to_the_app() {
        let ok = |u: &str| allowed_url(&tauri::Url::parse(u).unwrap());
        assert!(ok("tauri://localhost/index.html"));
        assert!(ok("http://tauri.localhost/"));
        assert!(!ok("https://example.com/"));
        assert!(!ok("http://evil.localhost.example/"));
        assert!(!ok("file:///C:/Windows/win.ini"));
        assert!(!ok("javascript:alert(1)"));
        assert!(ok("about:srcdoc"));
        assert!(!ok("siakapplugin://localhost/sandbox/runtime.js"));
        assert_eq!(ok("http://localhost:1420/"), cfg!(debug_assertions));
    }
}

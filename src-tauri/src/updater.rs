//! The update helper: a temporary copy of Siakap that shows an animation in a
//! small window while the installer runs, then opens the new Siakap.
//!
//! The old Siakap downloads and verifies the installer, copies its own
//! program into the update folder, starts that copy with the arguments below
//! and closes, so the installer can replace it. The copy waits for it to
//! close, runs the installer silently (no installer window), and its window
//! can only ask how that's going and open the installed Siakap afterwards.
//! It never opens the vault.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use siakap_core::error::CoreError;
use siakap_core::update;
use tauri::{Manager, State};

const FLAG: &str = "--siakap-update-helper";

#[derive(Debug, Clone)]
pub struct HelperArgs {
    pub installer: PathBuf,
    pub relaunch: PathBuf,
    pub anim: String,
    pub version: String,
    pub parent: u32,
}

impl HelperArgs {
    /// The helper's arguments, if this process was started as the helper.
    /// Anything that doesn't check out is refused (and the process exits).
    pub fn from_env() -> Option<Result<Self, String>> {
        let a: Vec<String> = std::env::args().collect();
        if a.get(1).map(String::as_str) != Some(FLAG) {
            return None;
        }
        Some(Self::parse(&a[2..], &update::update_dir()))
    }

    pub fn parse(a: &[String], dir: &Path) -> Result<Self, String> {
        let [installer, relaunch, anim, version, parent] = a else { return Err("wrong number of arguments".into()) };
        let installer = PathBuf::from(installer);
        if !update::is_downloaded_installer(&installer, dir) {
            return Err("not a downloaded installer".into());
        }
        let relaunch = PathBuf::from(relaunch);
        if !update::is_siakap_program(&relaunch) {
            return Err("not Siakap".into());
        }
        let anim = if update::is_animation(anim) { anim.clone() } else { "random".into() };
        if !update::is_plain_version(version) {
            return Err("bad version".into());
        }
        let parent = parent.parse().map_err(|_| "bad process id".to_string())?;
        Ok(Self { installer, relaunch, anim, version: version.clone(), parent })
    }
}

/// Copy this program into the update folder and start the copy as the helper.
/// The caller closes Siakap straight after.
pub fn spawn(installer: &Path, anim: &str, version: &str) -> Result<(), CoreError> {
    let exe =
        std::env::current_exe().map_err(|e| CoreError::invalid(format!("Couldn't find Siakap's program: {e}")))?;
    let dir = update::update_dir();
    std::fs::create_dir_all(&dir)?;
    // Copies left from earlier updates (one may still be in use; that's fine).
    if let Ok(rd) = std::fs::read_dir(&dir) {
        for e in rd.flatten() {
            if e.file_name().to_string_lossy().starts_with("siakap-update-helper-") {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
    let helper = dir.join(format!("siakap-update-helper-{}{}", std::process::id(), std::env::consts::EXE_SUFFIX));
    std::fs::copy(&exe, &helper).map_err(|e| CoreError::invalid(format!("Couldn't prepare the update window: {e}")))?;
    let anim = if update::is_animation(anim) { anim } else { "random" };
    std::process::Command::new(&helper)
        .arg(FLAG)
        .arg(installer)
        .arg(&exe)
        .arg(anim)
        .arg(version)
        .arg(std::process::id().to_string())
        .spawn()
        .map(|_| ())
        .map_err(|e| CoreError::invalid(format!("Couldn't start the update window: {e}")))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Stage {
    Waiting,
    Installing,
    Done,
    Failed,
}

pub struct Helper {
    args: HelperArgs,
    state: Mutex<(Stage, Option<String>)>,
    started: Mutex<Option<Instant>>,
}

impl Helper {
    fn set(&self, stage: Stage, error: Option<String>) {
        *self.state.lock().unwrap_or_else(|e| e.into_inner()) = (stage, error);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HelperInfo {
    anim: String,
    version: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HelperStatus {
    stage: Stage,
    elapsed_ms: u64,
    error: Option<String>,
}

#[tauri::command]
pub fn updater_info(h: State<'_, Helper>) -> HelperInfo {
    HelperInfo { anim: h.args.anim.clone(), version: h.args.version.clone() }
}

#[tauri::command]
pub fn updater_status(h: State<'_, Helper>) -> HelperStatus {
    let (stage, error) = h.state.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let elapsed_ms =
        h.started.lock().unwrap_or_else(|e| e.into_inner()).map(|s| s.elapsed().as_millis() as u64).unwrap_or(0);
    HelperStatus { stage, elapsed_ms, error }
}

/// Open the installed Siakap (the new one, or the old one if the install
/// failed) and close this window.
#[tauri::command]
pub fn updater_finish(app: tauri::AppHandle, h: State<'_, Helper>) {
    let (stage, _) = h.state.lock().unwrap_or_else(|e| e.into_inner()).clone();
    if matches!(stage, Stage::Waiting | Stage::Installing) {
        return; // never while the installer is still running
    }
    if stage == Stage::Done {
        let _ = std::fs::remove_file(&h.args.installer);
    }
    let _ = std::process::Command::new(&h.args.relaunch).spawn();
    close_soon(app);
}

/// Close without opening Siakap (after a failed install).
#[tauri::command]
pub fn updater_close(app: tauri::AppHandle, h: State<'_, Helper>) {
    let (stage, _) = h.state.lock().unwrap_or_else(|e| e.into_inner()).clone();
    if stage == Stage::Failed {
        close_soon(app);
    }
}

fn close_soon(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(200));
        app.exit(0);
    });
}

/// Debug builds only: pretend to install (for tests on any system).
fn test_install() -> Option<Result<i32, CoreError>> {
    #[cfg(debug_assertions)]
    if let Some(ms) = std::env::var("SIAKAP_TEST_INSTALL_MS").ok().and_then(|v| v.parse::<u64>().ok()) {
        std::thread::sleep(Duration::from_millis(ms));
        return Some(Ok(if std::env::var_os("SIAKAP_TEST_INSTALL_FAIL").is_some() { 2 } else { 0 }));
    }
    None
}

fn install(handle: tauri::AppHandle) {
    let h = handle.state::<Helper>();
    // The installer can only replace Siakap once it has closed.
    siakap_core::process::wait_for_exit(h.args.parent, Duration::from_secs(20));
    *h.started.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
    h.set(Stage::Installing, None);
    let result = test_install().unwrap_or_else(|| update::run_installer_silent(&h.args.installer));
    match result {
        Ok(0) => h.set(Stage::Done, None),
        Ok(code) => h.set(
            Stage::Failed,
            Some(format!("The installer stopped with code {code}, so the update wasn't installed. Your current Siakap is still there.")),
        ),
        Err(e) => h.set(Stage::Failed, Some(e.to_string())),
    }
}

/// Run as the helper: one small window, nothing else.
pub fn run(args: Result<HelperArgs, String>, context: tauri::Context<tauri::Wry>) {
    let Ok(args) = args else { std::process::exit(2) };
    let helper = Helper { args, state: Mutex::new((Stage::Waiting, None)), started: Mutex::new(None) };
    tauri::Builder::default()
        .plugin(crate::nav_guard())
        .manage(helper)
        .setup(|app| {
            #[allow(unused_mut)]
            let mut b = tauri::WebviewWindowBuilder::new(app, "updater", tauri::WebviewUrl::App("updater.html".into()))
                .title("Updating Siakap Terminal")
                .inner_size(460.0, 390.0)
                .resizable(false)
                .maximizable(false)
                .decorations(false)
                .background_color(tauri::window::Color(13, 17, 23, 255))
                .center()
                .focused(true);
            // Its own web view data, so it never shares (or locks) Siakap's.
            #[cfg(windows)]
            {
                b = b.data_directory(update::update_dir().join("webview"));
            }
            b.build()?;
            let handle = app.handle().clone();
            std::thread::Builder::new().name("update-install".into()).spawn(move || install(handle))?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![updater_info, updater_status, updater_finish, updater_close])
        .run(context)
        .expect("error while running the Siakap update window");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn helper_arguments() {
        let dir = tempfile::tempdir().unwrap();
        let inst = dir.path().join("Siakap-Terminal-0.10.0-setup.exe");
        std::fs::write(&inst, b"x").unwrap();
        let prog = dir.path().join("siakap-terminal");
        std::fs::write(&prog, b"x").unwrap();
        let a = |v: &[&str]| HelperArgs::parse(&v.iter().map(|s| s.to_string()).collect::<Vec<_>>(), dir.path());
        let i = inst.to_str().unwrap();
        let p = prog.to_str().unwrap();
        let ok = a(&[i, p, "storm", "0.10.0", "42"]).unwrap();
        assert_eq!((ok.anim.as_str(), ok.version.as_str(), ok.parent), ("storm", "0.10.0", 42));
        assert_eq!(a(&[i, p, "../../x", "0.10.0", "42"]).unwrap().anim, "random");
        assert!(a(&[p, p, "storm", "0.10.0", "42"]).is_err(), "only a downloaded installer");
        assert!(a(&[i, i, "storm", "0.10.0", "42"]).is_err(), "only Siakap is opened afterwards");
        assert!(a(&[i, p, "storm", "1 & calc", "42"]).is_err());
        assert!(a(&[i, p, "storm", "0.10.0"]).is_err());
    }
}

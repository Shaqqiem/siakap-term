//! Running helper programs: argument arrays only, never a shell string, and no
//! console window flashing on Windows.

use std::process::{Command, Stdio};

#[cfg(windows)]
pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug)]
pub struct Output {
    pub success: bool,
    pub stdout: String,
    pub stderr: String,
}

/// Build a `Command` with a fixed program and argument array.
pub fn command(program: &str, args: &[&str]) -> Command {
    let mut c = Command::new(program);
    c.args(args).stdin(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(CREATE_NO_WINDOW);
    }
    c
}

/// Run and capture output (decoding UTF-16LE output, as `wsl.exe` produces).
pub fn run_capture(program: &str, args: &[&str]) -> std::io::Result<Output> {
    let out = command(program, args).output()?;
    Ok(Output { success: out.status.success(), stdout: decode(&out.stdout), stderr: decode(&out.stderr) })
}

/// Run with a time limit. Output is drained on background threads so a chatty
/// program can't block; on timeout our own child is stopped and `TimedOut`
/// is returned (the caller must then re-check the real state).
pub fn run_capture_timeout(program: &str, args: &[&str], timeout: std::time::Duration) -> std::io::Result<Output> {
    let mut child = command(program, args).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn()?;
    let t_out = std::thread::spawn({
        let o = child.stdout.take();
        move || drain(o)
    });
    let t_err = std::thread::spawn({
        let e = child.stderr.take();
        move || drain(e)
    });
    let start = std::time::Instant::now();
    let status = loop {
        if let Some(st) = child.try_wait()? {
            break st;
        }
        if start.elapsed() >= timeout {
            let _ = child.kill();
            let _ = child.wait();
            return Err(std::io::Error::new(
                std::io::ErrorKind::TimedOut,
                format!("{program} did not finish within {} s", timeout.as_secs()),
            ));
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
    };
    let stdout = t_out.join().unwrap_or_default();
    let stderr = t_err.join().unwrap_or_default();
    Ok(Output { success: status.success(), stdout: decode(&stdout), stderr: decode(&stderr) })
}

/// Most output kept from one stream; the rest is read and dropped, so the program never blocks.
pub const MAX_OUTPUT: usize = 4 << 20;

fn drain(r: Option<impl std::io::Read>) -> Vec<u8> {
    let mut b = Vec::new();
    let Some(mut r) = r else { return b };
    let mut chunk = [0u8; 64 * 1024];
    while let Ok(n) = r.read(&mut chunk) {
        if n == 0 {
            break;
        }
        let room = MAX_OUTPUT.saturating_sub(b.len());
        b.extend_from_slice(&chunk[..n.min(room)]);
    }
    b
}

/// Decode bytes that may be UTF-16LE (with or without BOM) or UTF-8.
pub fn decode(b: &[u8]) -> String {
    let looks_utf16 = b.starts_with(&[0xFF, 0xFE])
        || (b.len() >= 2
            && b.len().is_multiple_of(2)
            && b.iter().skip(1).step_by(2).filter(|x| **x == 0).count() * 2 >= b.len() / 2);
    if looks_utf16 {
        let body = b.strip_prefix(&[0xFF, 0xFE]).unwrap_or(b);
        let units: Vec<u16> = body.as_chunks::<2>().0.iter().map(|c| u16::from_le_bytes(*c)).collect();
        String::from_utf16_lossy(&units)
    } else {
        String::from_utf8_lossy(b).into_owned()
    }
}

/// Find an executable on PATH (adds `.exe` on Windows).
pub fn which(name: &str) -> Option<std::path::PathBuf> {
    let path = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path) {
        // A relative PATH entry (like ".") would resolve against the current directory.
        if !dir.is_absolute() {
            continue;
        }
        let mut cands = vec![dir.join(name)];
        if cfg!(windows) && !name.to_ascii_lowercase().ends_with(".exe") {
            cands.push(dir.join(format!("{name}.exe")));
        }
        for c in cands {
            if c.is_file() {
                return Some(c);
            }
        }
    }
    None
}

/// Windows 11's snap layouts menu for Siakap's own window: Siakap draws its own
/// maximise button, so Windows can't show the menu on hover. Pressing Win+Z opens
/// it for the window in front, so this only presses it when that window is ours.
/// Returns false when nothing was pressed.
pub fn show_snap_layouts() -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
            GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VK_CONTROL,
            VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
        };
        use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
        // SAFETY: plain Win32 calls with values we own; SendInput reads the array we pass.
        unsafe {
            let w = GetForegroundWindow();
            let mut pid = 0u32;
            if w.is_null() || GetWindowThreadProcessId(w, &mut pid) == 0 || pid != std::process::id() {
                return false;
            }
            // A held modifier would turn Win+Z into another shortcut.
            if [VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN].iter().any(|&k| GetAsyncKeyState(k as i32) < 0) {
                return false;
            }
            let key = |vk: u16, up: bool| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT { wVk: vk, wScan: 0, dwFlags: if up { KEYEVENTF_KEYUP } else { 0 }, time: 0, dwExtraInfo: 0 },
                },
            };
            let z = b'Z' as u16;
            let keys = [key(VK_LWIN, false), key(z, false), key(z, true), key(VK_LWIN, true)];
            SendInput(keys.len() as u32, keys.as_ptr(), std::mem::size_of::<INPUT>() as i32) == keys.len() as u32
        }
    }
    #[cfg(not(windows))]
    false
}

/// Wait (up to `timeout`) for another process to end. Used by the update
/// helper, which may only start the installer once the old Siakap has closed.
/// Returns true when it ended (or doesn't exist).
pub fn wait_for_exit(pid: u32, timeout: std::time::Duration) -> bool {
    #[cfg(windows)]
    {
        use windows_sys::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
        use windows_sys::Win32::System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE};
        // SAFETY: a handle we own, closed below; a null handle means the process is gone.
        unsafe {
            let h = OpenProcess(PROCESS_SYNCHRONIZE, 0, pid);
            if h.is_null() {
                return true;
            }
            let r = WaitForSingleObject(h, timeout.as_millis().min(u32::MAX as u128 - 1) as u32);
            CloseHandle(h);
            r == WAIT_OBJECT_0
        }
    }
    #[cfg(not(windows))]
    {
        let until = std::time::Instant::now() + timeout;
        let path = format!("/proc/{pid}");
        if !std::path::Path::new("/proc/self").exists() {
            // No /proc (macOS): the caller only waits a moment.
            std::thread::sleep(timeout.min(std::time::Duration::from_secs(1)));
            return true;
        }
        while std::path::Path::new(&path).exists() {
            if std::time::Instant::now() >= until {
                return false;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::decode;

    #[test]
    fn output_past_the_limit_is_read_and_dropped() {
        let big = std::io::Cursor::new(vec![b'x'; super::MAX_OUTPUT + 100_000]);
        assert_eq!(super::drain(Some(big)).len(), super::MAX_OUTPUT);
        assert_eq!(super::drain(Some(std::io::Cursor::new(b"hi".to_vec()))), b"hi");
    }

    #[cfg(unix)]
    #[test]
    fn timeouts_stop_the_program() {
        use std::time::Duration;
        let ok = super::run_capture_timeout("/bin/sh", &["-c", "echo hi"], Duration::from_secs(5)).unwrap();
        assert!(ok.success && ok.stdout.contains("hi"));
        let t = std::time::Instant::now();
        let e = super::run_capture_timeout("/bin/sh", &["-c", "sleep 30"], Duration::from_millis(300)).unwrap_err();
        assert_eq!(e.kind(), std::io::ErrorKind::TimedOut);
        assert!(t.elapsed() < Duration::from_secs(5));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn waits_for_a_process_to_end() {
        use std::time::Duration;
        let mut child = std::process::Command::new("/bin/sh").args(["-c", "sleep 0.3"]).spawn().unwrap();
        let pid = child.id();
        let reaper = std::thread::spawn(move || child.wait());
        assert!(super::wait_for_exit(pid, Duration::from_secs(5)));
        reaper.join().unwrap().unwrap();
        assert!(super::wait_for_exit(u32::MAX - 7, Duration::from_millis(10)), "no such process");
    }

    #[test]
    fn decodes_utf16_and_utf8() {
        let s: Vec<u8> = "Ubuntu\r\nDebian\r\n".encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
        assert_eq!(decode(&s), "Ubuntu\r\nDebian\r\n");
        assert_eq!(decode(b"hello"), "hello");
        assert_eq!(decode(&[0xFF, 0xFE, b'a', 0]), "a");
    }
}

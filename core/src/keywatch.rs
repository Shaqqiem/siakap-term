//! Notices about Yubico security keys: plugged in, removed, moved to WSL and
//! back. Everything is read locally (Windows device list / usbipd, Linux
//! sysfs, macOS ioreg); nothing goes over the network.
//!
//! [`Watcher::poll`] is called every couple of seconds by the app. It compares
//! what it sees with the previous look and returns what changed.

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use serde::Serialize;

/// Yubico's USB vendor id.
pub const YUBICO_VID: u16 = 0x1050;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Key {
    /// Stable while the key stays in the same port.
    pub id: String,
    pub name: String,
    /// Windows only: attached to WSL with usbipd (None where unknown).
    pub attached: Option<bool>,
    /// Windows only: usbipd's BUSID, when known.
    pub bus: Option<String>,
}

/// Whether a security key is around, for the Key button's colour.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Presence {
    pub connected: bool,
    /// One of them is attached to WSL.
    pub attached: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum KeyEvent {
    Plugged {
        name: String,
    },
    Removed {
        name: String,
    },
    /// Moved to WSL (usbipd attach), by Siakap or any other tool.
    Attached {
        name: String,
        bus: Option<String>,
    },
    /// Back to Windows (usbipd detach).
    Detached {
        name: String,
        bus: Option<String>,
    },
}

impl KeyEvent {
    /// Titles and texts follow the desktop Attach/Detach helper's format
    /// ("Security key - attached", "BUSID 1-3. Ready for WSL USB access."), without brand names.
    pub fn title(&self) -> &'static str {
        match self {
            Self::Plugged { .. } => "Security key - connected",
            Self::Removed { .. } => "Security key - removed",
            Self::Attached { .. } => "Security key - attached",
            Self::Detached { .. } => "Security key - detached",
        }
    }
    pub fn text(&self) -> String {
        let bus = |b: &Option<String>| b.as_ref().map(|b| format!("BUSID {b}. ")).unwrap_or_default();
        match self {
            Self::Plugged { .. } => "A security key was plugged in.".into(),
            Self::Removed { .. } => "A security key was unplugged.".into(),
            Self::Attached { bus: b, .. } => format!("{}Ready for WSL USB access.", bus(b)),
            Self::Detached { bus: b, .. } => format!("{}Available to Windows again.", bus(b)),
        }
    }
}

/// What changed between two looks. Pure, unit-tested.
pub fn diff(before: &[Key], after: &[Key]) -> Vec<KeyEvent> {
    let b: BTreeMap<&str, &Key> = before.iter().map(|k| (k.id.as_str(), k)).collect();
    let a: BTreeMap<&str, &Key> = after.iter().map(|k| (k.id.as_str(), k)).collect();
    let mut out = Vec::new();
    for (id, k) in &a {
        match b.get(id) {
            None => {
                out.push(KeyEvent::Plugged { name: k.name.clone() });
                if k.attached == Some(true) {
                    out.push(KeyEvent::Attached { name: k.name.clone(), bus: k.bus.clone() });
                }
            }
            Some(old) => match (old.attached, k.attached) {
                (Some(false) | None, Some(true)) => {
                    out.push(KeyEvent::Attached { name: k.name.clone(), bus: k.bus.clone() })
                }
                (Some(true), Some(false)) => out.push(KeyEvent::Detached { name: k.name.clone(), bus: k.bus.clone() }),
                _ => {}
            },
        }
    }
    for (id, k) in &b {
        if !a.contains_key(id) {
            out.push(KeyEvent::Removed { name: k.name.clone() });
        }
    }
    out
}

/// The name shown for a key. Always generic: product and brand names are
/// never put on screen.
pub fn name_for_pid(_pid: u16) -> &'static str {
    "Security key"
}

/// Parse `USB\VID_1050&PID_0407\...` (whole devices only, not `&MI_` interfaces).
pub fn pid_from_instance(instance: &str) -> Option<u16> {
    let up = instance.to_ascii_uppercase();
    let rest = up.strip_prefix("USB\\VID_1050&PID_")?;
    let pid = rest.get(..4)?;
    if rest[4..].starts_with("&MI_") {
        return None;
    }
    u16::from_str_radix(pid, 16).ok()
}

/// Keys from `ioreg -p IOUSB -l -w0` (macOS).
pub fn parse_ioreg(text: &str) -> Vec<Key> {
    let mut out = Vec::new();
    for block in text.split("+-o ").skip(1) {
        let mut vendor = None;
        let mut name = None;
        let mut location = None;
        for line in block.lines() {
            let line = line.trim().trim_start_matches('|').trim();
            let Some((k, v)) = line.split_once(" = ") else { continue };
            let v = v.trim().trim_matches('"');
            match k.trim().trim_matches('"') {
                "idVendor" => vendor = v.parse::<u32>().ok(),
                "USB Product Name" | "kUSBProductString" if name.is_none() => name = Some(v.to_string()),
                "locationID" => location = Some(v.to_string()),
                _ => {}
            }
        }
        if vendor == Some(u32::from(YUBICO_VID)) {
            let head = block.lines().next().unwrap_or("").split("  <").next().unwrap_or("").trim().to_string();
            let _ = name; // the device's own product name is not shown
            let name = name_for_pid(0).to_string();
            out.push(Key { id: format!("mac:{}", location.unwrap_or(head)), name, attached: None, bus: None });
        }
    }
    out
}

/// Keys under a Linux `/sys/bus/usb/devices` folder.
pub fn read_sysfs(root: &std::path::Path) -> Vec<Key> {
    let mut out = Vec::new();
    let Ok(rd) = std::fs::read_dir(root) else { return out };
    for e in rd.flatten() {
        let dir = e.file_name().to_string_lossy().to_string();
        if dir.contains(':') {
            continue; // an interface, not a device
        }
        let read = |f: &str| std::fs::read_to_string(e.path().join(f)).map(|s| s.trim().to_string()).ok();
        if read("idVendor").as_deref() != Some("1050") {
            continue;
        }
        let pid = read("idProduct").and_then(|p| u16::from_str_radix(&p, 16).ok()).unwrap_or(0);
        let name = name_for_pid(pid).to_string();
        out.push(Key { id: format!("linux:{dir}"), name, attached: None, bus: None });
    }
    out.sort_by(|a, b| a.id.cmp(&b.id));
    out
}

#[cfg(windows)]
fn windows_present() -> Vec<Key> {
    use windows_sys::Win32::Devices::DeviceAndDriverInstallation::{
        SetupDiDestroyDeviceInfoList, SetupDiEnumDeviceInfo, SetupDiGetClassDevsW, SetupDiGetDeviceInstanceIdW,
        DIGCF_ALLCLASSES, DIGCF_PRESENT, SP_DEVINFO_DATA,
    };
    use windows_sys::Win32::Foundation::INVALID_HANDLE_VALUE;

    let mut out = Vec::new();
    let enumerator: Vec<u16> = "USB\0".encode_utf16().collect();
    // SAFETY: plain Win32 calls with buffers we own; the list is destroyed below.
    unsafe {
        let set = SetupDiGetClassDevsW(
            std::ptr::null(),
            enumerator.as_ptr(),
            std::ptr::null_mut(),
            DIGCF_PRESENT | DIGCF_ALLCLASSES,
        );
        if set as isize == INVALID_HANDLE_VALUE as isize {
            return out;
        }
        let mut i = 0u32;
        loop {
            let mut info: SP_DEVINFO_DATA = std::mem::zeroed();
            info.cbSize = std::mem::size_of::<SP_DEVINFO_DATA>() as u32;
            if SetupDiEnumDeviceInfo(set, i, &mut info) == 0 {
                break;
            }
            i += 1;
            let mut buf = [0u16; 512];
            let mut need = 0u32;
            if SetupDiGetDeviceInstanceIdW(set, &info, buf.as_mut_ptr(), buf.len() as u32, &mut need) == 0 {
                continue;
            }
            let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            let id = String::from_utf16_lossy(&buf[..len]);
            if let Some(pid) = pid_from_instance(&id) {
                out.push(Key {
                    id: id.to_ascii_uppercase(),
                    name: name_for_pid(pid).into(),
                    attached: None,
                    bus: None,
                });
            }
        }
        SetupDiDestroyDeviceInfoList(set);
    }
    out
}

/// Remembers the last look and reports changes.
pub struct Watcher {
    last: Option<Vec<Key>>,
    /// Windows: usbipd's attach state per key id, and when it was read.
    #[cfg_attr(not(windows), allow(dead_code))]
    usbipd: BTreeMap<String, (bool, Option<String>)>,
    #[cfg_attr(not(windows), allow(dead_code))]
    usbipd_read: Option<Instant>,
    #[cfg_attr(windows, allow(dead_code))]
    sysfs: std::path::PathBuf,
}

/// How often usbipd is asked while a key is present (it's a separate program,
/// so not on every poll). A change in the device list asks at once.
pub const USBIPD_EVERY: Duration = Duration::from_secs(12);

impl Default for Watcher {
    fn default() -> Self {
        Self::new()
    }
}

impl Watcher {
    pub fn new() -> Self {
        Self { last: None, usbipd: BTreeMap::new(), usbipd_read: None, sysfs: "/sys/bus/usb/devices".into() }
    }

    /// For tests: read Linux keys from another folder.
    pub fn with_sysfs(root: impl Into<std::path::PathBuf>) -> Self {
        Self { sysfs: root.into(), ..Self::new() }
    }

    /// Is a key connected now (and is one attached to WSL)? None before the first look.
    pub fn presence(&self) -> Option<Presence> {
        self.last.as_ref().map(|keys| Presence {
            connected: !keys.is_empty(),
            attached: keys.iter().any(|k| k.attached == Some(true)),
        })
    }

    /// Ask usbipd on the next poll (e.g. right after Siakap attached a key).
    pub fn refresh_soon(&mut self) {
        self.usbipd_read = None;
    }

    /// Look now. The first call only learns the starting state (no events).
    pub fn poll(&mut self) -> Vec<KeyEvent> {
        let now = self.look();
        let events = match &self.last {
            Some(before) => diff(before, &now),
            None => Vec::new(),
        };
        self.last = Some(now);
        events
    }

    /// Forget what was seen, so the next poll starts quietly (e.g. after Siakap
    /// itself moved the key, which it already reported).
    pub fn rebaseline(&mut self) {
        self.usbipd_read = None;
        self.last = Some(self.look());
    }

    fn look(&mut self) -> Vec<Key> {
        #[cfg(windows)]
        {
            let mut keys = windows_present();
            let changed = self.last.as_ref().is_none_or(|l| ids(l) != ids(&keys));
            let due = self.usbipd_read.is_none_or(|t| t.elapsed() >= USBIPD_EVERY);
            // usbipd only runs while a key is (or just was) around.
            if changed || (due && (!keys.is_empty() || !self.usbipd.is_empty())) {
                self.read_usbipd();
            }
            for k in &mut keys {
                if let Some((attached, bus)) = self.usbipd.get(&k.id) {
                    k.attached = Some(*attached);
                    k.bus = bus.clone();
                }
            }
            // A key attached to WSL may drop out of Windows' own list; usbipd still sees it.
            for (id, (attached, bus)) in &self.usbipd {
                if *attached && !keys.iter().any(|k| &k.id == id) {
                    let pid = pid_from_instance(id).unwrap_or(0);
                    keys.push(Key {
                        id: id.clone(),
                        name: name_for_pid(pid).into(),
                        attached: Some(true),
                        bus: bus.clone(),
                    });
                }
            }
            keys
        }
        #[cfg(target_os = "macos")]
        {
            let _ = &self.sysfs;
            match crate::process::run_capture_timeout(
                "/usr/sbin/ioreg",
                &["-p", "IOUSB", "-l", "-w0"],
                Duration::from_secs(4),
            ) {
                Ok(o) if o.success => parse_ioreg(&o.stdout),
                // Can't look: keep the last answer rather than report removals.
                _ => self.last.clone().unwrap_or_default(),
            }
        }
        #[cfg(all(unix, not(target_os = "macos")))]
        {
            read_sysfs(&self.sysfs)
        }
    }

    #[cfg(windows)]
    fn read_usbipd(&mut self) {
        self.usbipd_read = Some(Instant::now());
        match crate::security_key::state() {
            Ok(devs) => {
                self.usbipd = devs
                    .into_iter()
                    .filter(|d| d.bus_id.is_some())
                    .map(|d| (d.instance_id.to_ascii_uppercase(), (d.attached, d.bus_id.clone())))
                    .collect();
            }
            // Not installed, or failed: attach state unknown.
            Err(_) => self.usbipd.clear(),
        }
    }
}

#[cfg(windows)]
fn ids(keys: &[Key]) -> Vec<&str> {
    let mut v: Vec<&str> = keys.iter().map(|k| k.id.as_str()).collect();
    v.sort_unstable();
    v
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(id: &str, attached: Option<bool>) -> Key {
        Key { id: id.into(), name: format!("key {id}"), attached, bus: Some("1-3".into()) }
    }

    #[test]
    fn presence_follows_the_last_look() {
        let mut w = Watcher::new();
        assert_eq!(w.presence(), None, "nothing known before the first look");
        let k = |attached| Key { id: "a".into(), name: "key".into(), attached, bus: None };
        w.last = Some(vec![]);
        assert_eq!(w.presence(), Some(Presence { connected: false, attached: false }));
        w.last = Some(vec![k(Some(false))]);
        assert_eq!(w.presence(), Some(Presence { connected: true, attached: false }));
        w.last = Some(vec![k(Some(true))]);
        assert_eq!(w.presence(), Some(Presence { connected: true, attached: true }));
    }

    #[test]
    fn diff_reports_plug_remove_and_wsl_moves() {
        let a = key("a", Some(false));
        assert_eq!(diff(&[], std::slice::from_ref(&a)), vec![KeyEvent::Plugged { name: "key a".into() }]);
        assert_eq!(diff(std::slice::from_ref(&a), &[]), vec![KeyEvent::Removed { name: "key a".into() }]);
        assert_eq!(
            diff(std::slice::from_ref(&a), &[key("a", Some(true))]),
            vec![KeyEvent::Attached { name: "key a".into(), bus: Some("1-3".into()) }]
        );
        assert_eq!(
            diff(&[key("a", Some(true))], std::slice::from_ref(&a)),
            vec![KeyEvent::Detached { name: "key a".into(), bus: Some("1-3".into()) }]
        );
        // Unknown attach state (no usbipd) is never read as "detached".
        assert!(diff(&[key("a", Some(true))], &[key("a", None)]).is_empty());
        assert!(diff(std::slice::from_ref(&a), std::slice::from_ref(&a)).is_empty());
        // Plugged in while already attached (usbipd auto-attach).
        assert_eq!(diff(&[], &[key("b", Some(true))]).len(), 2);
        // The helper's format, with no brand or product names.
        let ev = KeyEvent::Attached { name: "Security key".into(), bus: Some("1-3".into()) };
        assert_eq!(
            (ev.title(), ev.text().as_str()),
            ("Security key - attached", "BUSID 1-3. Ready for WSL USB access.")
        );
        let ev = KeyEvent::Detached { name: "Security key".into(), bus: None };
        assert_eq!(ev.text(), "Available to Windows again.");
        for ev in [
            KeyEvent::Plugged { name: name_for_pid(0x0407).into() },
            KeyEvent::Removed { name: name_for_pid(0x0407).into() },
            KeyEvent::Attached { name: name_for_pid(0x0407).into(), bus: None },
            KeyEvent::Detached { name: name_for_pid(0x0407).into(), bus: None },
        ] {
            let all = format!("{} {}", ev.title(), ev.text()).to_lowercase();
            assert!(!all.contains("yubi"), "brand name on screen: {all}");
        }
    }

    #[test]
    fn windows_instance_ids() {
        assert_eq!(pid_from_instance(r"USB\VID_1050&PID_0407\5&2B1C&0&3"), Some(0x0407));
        assert_eq!(pid_from_instance(r"usb\vid_1050&pid_0120\6&1"), Some(0x0120));
        assert_eq!(pid_from_instance(r"USB\VID_1050&PID_0407&MI_01\6&1&0&0001"), None, "an interface, not the key");
        assert_eq!(pid_from_instance(r"USB\VID_046D&PID_C52B\5&1"), None);
        assert_eq!(pid_from_instance(r"HID\VID_1050&PID_0407&MI_00\7&1"), None);
        assert_eq!(name_for_pid(0x0407), "Security key");
    }

    #[test]
    fn macos_ioreg_output() {
        let text = r#"+-o Root  <class IORegistryEntry, id 0x100000100, retain 31>
  +-o AppleT8112USBXHCI@00000000  <class AppleT8112USBXHCI, id 0x1000002f5>
    +-o YubiKey OTP+FIDO+CCID@01100000  <class IOUSBHostDevice, id 0x100000abc, registered>
    |   {
    |     "idProduct" = 1031
    |     "idVendor" = 4176
    |     "USB Product Name" = "YubiKey OTP+FIDO+CCID"
    |     "locationID" = 17825792
    |   }
    +-o USB Receiver@01200000  <class IOUSBHostDevice, id 0x100000abd>
    |   {
    |     "idVendor" = 1133
    |     "USB Product Name" = "USB Receiver"
    |   }
"#;
        let keys = parse_ioreg(text);
        assert_eq!(
            keys,
            vec![Key { id: "mac:17825792".into(), name: "Security key".into(), attached: None, bus: None }]
        );
    }

    // The watcher reads sysfs on Linux only (ioreg on a Mac, the device list on Windows).
    #[cfg(all(unix, not(target_os = "macos")))]
    #[test]
    fn linux_sysfs_and_polling() {
        let d = tempfile::tempdir().unwrap();
        let mk = |dir: &str, vid: &str, product: &str| {
            let p = d.path().join(dir);
            std::fs::create_dir_all(&p).unwrap();
            std::fs::write(p.join("idVendor"), format!("{vid}\n")).unwrap();
            std::fs::write(p.join("idProduct"), "0407\n").unwrap();
            std::fs::write(p.join("product"), format!("{product}\n")).unwrap();
        };
        mk("1-2", "046d", "Mouse");
        let mut w = Watcher::with_sysfs(d.path());
        assert!(w.poll().is_empty(), "the first look only learns the state");
        mk("1-3", "1050", "YubiKey OTP+FIDO+CCID");
        mk("1-3:1.0", "1050", "interface"); // interfaces are ignored
        assert_eq!(w.poll(), vec![KeyEvent::Plugged { name: "Security key".into() }]);
        assert!(w.poll().is_empty());
        std::fs::remove_dir_all(d.path().join("1-3")).unwrap();
        assert_eq!(w.poll(), vec![KeyEvent::Removed { name: "Security key".into() }]);
        mk("1-4", "1050", "bad\u{7}name");
        w.rebaseline();
        assert!(w.poll().is_empty(), "rebaseline swallows what was already reported");
        assert_eq!(read_sysfs(d.path())[0].name, "Security key", "the device's own name is never shown");
    }
}

//! "Touch your security key" for a key attached to WSL.
//!
//! When the key is attached to WSL, Windows can't see what asks it for a touch
//! (ssh, git, gpg inside WSL). This watches the
//! key's USB traffic inside WSL (Linux `usbmon`) and recognises:
//!
//! * FIDO2 (CTAPHID): the key's own KEEPALIVE "user presence needed". Certain.
//! * U2F: a register/authenticate request answered "conditions not satisfied"
//!   (0x6985), which is how U2F asks for a touch. Reliable inference.
//! * PIV / OpenPGP (CCID): a signing/decryption command answered with a time
//!   extension. An estimate: a slow operation looks the same.
//!
//! Only the first bytes of packets on the key's own FIDO and smart-card
//! endpoints are looked at, in memory. Nothing is stored or logged.
//!
//! The parsing and detection here are pure and unit-tested; starting the
//! monitor inside WSL is in [`Monitor`].

use std::collections::HashMap;
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::error::{CoreError, Result};

/// Yubico's USB vendor id.
const VENDOR: u16 = 0x1050;
pub const USBMON: &str = "/sys/kernel/debug/usb/usbmon/0u";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TouchKind {
    /// FIDO2: the key says it needs a touch.
    Fido,
    /// U2F: waiting for user presence.
    U2f,
    /// PIV / OpenPGP: probably waiting for a touch (or just slow).
    SmartCard,
}

impl TouchKind {
    pub fn message(self) -> &'static str {
        match self {
            Self::Fido => "Something in WSL is waiting for you to touch your security key. Touch it to continue.",
            Self::U2f => "A sign-in in WSL is waiting for you to touch your security key.",
            Self::SmartCard => {
                "A smart-card operation in WSL is waiting. If your security key is blinking, touch it. \
                 (A slow operation can also cause this.)"
            }
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EpKind {
    Fido,
    SmartCard,
}

/// (bus, device, 'I'|'B', 'i'|'o', endpoint number)
pub type Addr = (u32, u32, char, char, u32);

/// Map the key's endpoints from `grep -H . <sysfs files>` output (`path:value`).
pub fn parse_discovery(out: &str) -> HashMap<Addr, EpKind> {
    #[derive(Default)]
    struct Dev {
        vendor: Option<u16>,
        bus: Option<u32>,
        num: Option<u32>,
    }
    #[derive(Default)]
    struct Ep {
        addr: Option<u32>,
        attrs: Option<u32>,
        size: Option<u32>,
    }
    let mut devs: HashMap<String, Dev> = HashMap::new();
    let mut ifaces: HashMap<String, u32> = HashMap::new();
    let mut eps: HashMap<(String, String), Ep> = HashMap::new();
    let hex = |v: &str| u32::from_str_radix(v.trim(), 16).ok();
    for line in out.lines() {
        let Some(rest) = line.strip_prefix("/sys/bus/usb/devices/") else { continue };
        let Some((path, value)) = rest.split_once(':').and_then(|(a, b)| {
            // The interface dir itself contains ':' ("1-1:1.0"), so split at the file name.
            let full = format!("{a}:{b}");
            let i = full.rfind('/')?;
            let (dir, file_val) = full.split_at(i);
            let (file, val) = file_val[1..].split_once(':')?;
            Some((format!("{dir}/{file}"), val.to_string()))
        }) else {
            continue;
        };
        let parts: Vec<&str> = path.split('/').collect();
        match parts.as_slice() {
            [dev, file] if !dev.contains(':') => {
                let d = devs.entry(dev.to_string()).or_default();
                match *file {
                    "idVendor" => d.vendor = hex(&value).map(|v| v as u16),
                    "busnum" => d.bus = value.trim().parse().ok(),
                    "devnum" => d.num = value.trim().parse().ok(),
                    _ => {}
                }
            }
            [iface, "bInterfaceClass"] if iface.contains(':') => {
                if let Some(c) = hex(&value) {
                    ifaces.insert(iface.to_string(), c);
                }
            }
            [iface, ep, file] if iface.contains(':') && ep.starts_with("ep_") => {
                let e = eps.entry((iface.to_string(), ep.to_string())).or_default();
                match *file {
                    "bEndpointAddress" => e.addr = hex(&value),
                    "bmAttributes" => e.attrs = hex(&value),
                    "wMaxPacketSize" => e.size = hex(&value),
                    _ => {}
                }
            }
            _ => {}
        }
    }
    let mut map = HashMap::new();
    for ((iface, _), e) in &eps {
        let dev_name = iface.split(':').next().unwrap_or("");
        let Some(d) = devs.get(dev_name) else { continue };
        let (Some(VENDOR), Some(bus), Some(num)) = (d.vendor, d.bus, d.num) else { continue };
        let (Some(class), Some(addr), Some(attrs)) = (ifaces.get(iface), e.addr, e.attrs) else { continue };
        let dir = if addr & 0x80 != 0 { 'i' } else { 'o' };
        let kind = match (class, attrs & 3) {
            // HID interrupt endpoints with 64-byte packets: FIDO (the OTP keyboard has 8).
            (0x03, 3) if e.size.unwrap_or(0) & 0x7ff >= 64 => EpKind::Fido,
            (0x0b, 2) => EpKind::SmartCard,
            _ => continue,
        };
        let t = if kind == EpKind::Fido { 'I' } else { 'B' };
        map.insert((bus, num, t, dir, addr & 15), kind);
    }
    map
}

/// One usbmon text line: the address and the first bytes of its data, for
/// submissions going out and successful completions coming in. Anything else: None.
pub fn parse_usbmon(line: &str) -> Option<(Addr, Vec<u8>)> {
    let f: Vec<&str> = line.split_whitespace().collect();
    if f.len() < 8 || !matches!(f[2], "S" | "C") {
        return None;
    }
    let a: Vec<&str> = f[3].split(':').collect();
    let [td, bus, dev, ep] = a.as_slice() else { return None };
    let mut td = td.chars();
    let (t, d) = (td.next()?, td.next()?);
    if !matches!(t, 'B' | 'I') || !matches!(d, 'i' | 'o') || td.next().is_some() {
        return None;
    }
    if !matches!((f[2], d), ("S", 'o') | ("C", 'i')) {
        return None;
    }
    if f[2] == "C" && f[4].split(':').next()?.parse::<i32>().ok()? != 0 {
        return None;
    }
    if f[6] != "=" {
        return None;
    }
    // At most the first 32 bytes: only headers are needed, never whole payloads.
    let hex: String = f[7..f.len().min(15)].concat().chars().take(64).collect();
    if !hex.len().is_multiple_of(2) || !hex.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let data = (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16))
        .collect::<std::result::Result<Vec<_>, _>>()
        .ok()?;
    Some(((bus.parse().ok()?, dev.parse().ok()?, t, d, ep.parse().ok()?), data))
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
enum WaitKey {
    Fido(u32, u32, [u8; 4]),
    Card(u32, u32, u8, u8),
}

impl WaitKey {
    fn device(&self) -> (u32, u32) {
        match self {
            Self::Fido(b, d, _) | Self::Card(b, d, ..) => (*b, *d),
        }
    }
}

/// Turns usbmon lines into touch alerts (one per request, at most one per
/// device every 4 s).
pub struct Detector {
    endpoints: HashMap<Addr, EpKind>,
    pending: HashMap<WaitKey, Instant>,
    u2f: HashMap<WaitKey, Instant>,
    waiting: HashMap<WaitKey, Instant>,
    last_alert: HashMap<(u32, u32), Instant>,
}

impl Default for Detector {
    fn default() -> Self {
        Self::new()
    }
}

impl Detector {
    pub fn new() -> Self {
        Self {
            endpoints: HashMap::new(),
            pending: HashMap::new(),
            u2f: HashMap::new(),
            waiting: HashMap::new(),
            last_alert: HashMap::new(),
        }
    }

    pub fn has_key(&self) -> bool {
        !self.endpoints.is_empty()
    }

    pub fn update_devices(&mut self, endpoints: HashMap<Addr, EpKind>) {
        let active: std::collections::HashSet<(u32, u32)> = endpoints.keys().map(|k| (k.0, k.1)).collect();
        self.pending.retain(|k, _| active.contains(&k.device()));
        self.u2f.retain(|k, _| active.contains(&k.device()));
        self.waiting.retain(|k, _| active.contains(&k.device()));
        self.last_alert.retain(|k, _| active.contains(k));
        self.endpoints = endpoints;
    }

    fn alert(&mut self, key: WaitKey, kind: TouchKind, now: Instant) -> Option<TouchKind> {
        let previous = self.waiting.insert(key.clone(), now);
        let dev = key.device();
        let fresh = previous.is_none_or(|p| now.duration_since(p) > Duration::from_secs(6));
        let quiet = self.last_alert.get(&dev).is_none_or(|t| now.duration_since(*t) >= Duration::from_secs(4));
        if fresh && quiet {
            self.last_alert.insert(dev, now);
            Some(kind)
        } else {
            None
        }
    }

    /// Feed one usbmon line; returns an alert when a touch is (likely) needed.
    pub fn feed(&mut self, line: &str, now: Instant) -> Option<TouchKind> {
        let (addr, data) = parse_usbmon(line)?;
        let kind = *self.endpoints.get(&addr)?;
        for (map, ttl) in [(&mut self.pending, 120), (&mut self.u2f, 120), (&mut self.waiting, 10)] {
            map.retain(|_, t| now.duration_since(*t) <= Duration::from_secs(ttl));
        }
        let (bus, dev, _, dir, _) = addr;
        match kind {
            EpKind::Fido => {
                // Only the first packet of a CTAPHID message has the command byte (bit 7 set).
                if data.len() < 7 || data[4] & 0x80 == 0 {
                    return None;
                }
                let key = WaitKey::Fido(bus, dev, [data[0], data[1], data[2], data[3]]);
                let cmd = data[4];
                let len = u16::from_be_bytes([data[5], data[6]]);
                if dir == 'o' {
                    if cmd == 0x83 && data.len() >= 11 {
                        // U2F register, or authenticate with "enforce user presence" (not check-only).
                        let (cla, ins, p1) = (data[7], data[8], data[9]);
                        if cla == 0 && (ins == 1 || (ins == 2 && p1 == 3)) {
                            self.u2f.insert(key, now);
                        } else {
                            self.u2f.remove(&key);
                        }
                    }
                    return None;
                }
                if cmd == 0xbb && len == 1 && data.len() >= 8 {
                    // KEEPALIVE: 2 = UPNEEDED (1 = still processing).
                    if data[7] == 2 {
                        return self.alert(key, TouchKind::Fido, now);
                    }
                    self.waiting.remove(&key);
                } else if cmd == 0x83
                    && len == 2
                    && data.get(7..9) == Some(&[0x69, 0x85])
                    && self.u2f.contains_key(&key)
                {
                    return self.alert(key, TouchKind::U2f, now);
                } else {
                    self.waiting.remove(&key);
                    self.u2f.remove(&key);
                }
                None
            }
            EpKind::SmartCard => {
                if data.len() < 10 {
                    return None;
                }
                let key = WaitKey::Card(bus, dev, data[5], data[6]);
                if dir == 'o' && data[0] == 0x6f {
                    // PC_to_RDR_XfrBlock: PIV GENERAL AUTHENTICATE, OpenPGP PSO or INTERNAL AUTHENTICATE.
                    let crypto = data.len() >= 14 && matches!(data[11], 0x87 | 0x2a | 0x88);
                    // PIV management-key authentication (key 9B) never needs a touch.
                    if crypto && !(data[11] == 0x87 && data[13] == 0x9b) {
                        self.pending.insert(key, now);
                    } else {
                        self.pending.remove(&key);
                    }
                } else if dir == 'i' && data[0] == 0x80 {
                    if data[7] & 0xc0 == 0x80 {
                        // Time extension: matched to an actual crypto request that's been running a while.
                        if self.pending.get(&key).is_some_and(|t| now.duration_since(*t) >= Duration::from_millis(750))
                        {
                            return self.alert(key, TouchKind::SmartCard, now);
                        }
                    } else {
                        self.pending.remove(&key);
                        self.waiting.remove(&key);
                    }
                }
                None
            }
        }
    }
}

// ---------------------------------------------------------------- inside WSL

/// The watcher running inside one WSL distro: `cat` of usbmon as root, read on
/// a background thread. Dropping it stops it.
pub struct Monitor {
    child: std::process::Child,
    pub distro: String,
    lines: std::sync::mpsc::Receiver<String>,
}

impl Drop for Monitor {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// `wsl.exe` arguments for a distro, as root, running one fixed program.
fn root_args<'a>(distro: &'a str, program: &'a [&'a str]) -> Vec<&'a str> {
    let mut v = vec!["-d", distro, "-u", "root", "--exec"];
    v.extend_from_slice(program);
    v
}

impl Monitor {
    /// Load usbmon, mount debugfs if needed, and start reading. Errors say
    /// plainly when this WSL kernel has no usbmon.
    pub fn start(wsl: &str, distro: &str) -> Result<Self> {
        use std::io::BufRead;
        let t = Duration::from_secs(15);
        let run = |p: &[&str]| crate::process::run_capture_timeout(wsl, &root_args(distro, p), t);
        // Either may already be done (or built in); the read below is the real test.
        let _ = run(&["modprobe", "usbmon"]);
        let _ = run(&["mount", "-t", "debugfs", "debugfs", "/sys/kernel/debug"]);
        let probe = run(&["test", "-r", USBMON])
            .map_err(|e| CoreError::usbipd(format!("Couldn't run a command in WSL: {e}")))?;
        if !probe.success {
            return Err(CoreError::usbipd(
                "This WSL kernel has no USB monitor (usbmon), so Siakap can't see when a key attached to WSL wants a touch.",
            ));
        }
        let mut child = crate::process::command(wsl, &root_args(distro, &["cat", USBMON]))
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map_err(|e| CoreError::usbipd(format!("Couldn't start the USB monitor in WSL: {e}")))?;
        let out = child.stdout.take().ok_or_else(|| CoreError::usbipd("The USB monitor gave no output."))?;
        let (tx, rx) = std::sync::mpsc::sync_channel::<String>(4096);
        std::thread::Builder::new()
            .name("usbmon-read".into())
            .spawn(move || {
                let mut r = std::io::BufReader::new(out);
                let mut line = String::new();
                loop {
                    line.clear();
                    // Lines are bounded by the kernel (32 data bytes); cap anyway.
                    match std::io::Read::take(&mut r, 4096).read_line(&mut line) {
                        Ok(0) | Err(_) => break,
                        Ok(_) => match tx.try_send(line.clone()) {
                            // Too far behind: drop the line rather than grow memory.
                            Ok(()) | Err(std::sync::mpsc::TrySendError::Full(_)) => {}
                            Err(std::sync::mpsc::TrySendError::Disconnected(_)) => break,
                        },
                    }
                }
            })
            .map_err(|e| CoreError::usbipd(e.to_string()))?;
        Ok(Self { child, distro: distro.to_string(), lines: rx })
    }

    /// Still running?
    pub fn alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }

    /// Lines read so far (non-blocking, waits up to `wait` for the first).
    pub fn drain(&self, wait: Duration) -> Vec<String> {
        let mut v = Vec::new();
        if let Ok(l) = self.lines.recv_timeout(wait) {
            v.push(l);
        }
        while let Ok(l) = self.lines.try_recv() {
            v.push(l);
            if v.len() > 20_000 {
                break;
            }
        }
        v
    }
}

/// Read the key's endpoints in a running distro (no root needed).
pub fn discover(wsl: &str, distro: &str) -> Result<HashMap<Addr, EpKind>> {
    let args = [
        "-d",
        distro,
        "--exec",
        "find",
        "-L",
        "/sys/bus/usb/devices",
        "-mindepth",
        "2",
        "-maxdepth",
        "3",
        "(",
        "-name",
        "idVendor",
        "-o",
        "-name",
        "busnum",
        "-o",
        "-name",
        "devnum",
        "-o",
        "-name",
        "bInterfaceClass",
        "-o",
        "-name",
        "bEndpointAddress",
        "-o",
        "-name",
        "bmAttributes",
        "-o",
        "-name",
        "wMaxPacketSize",
        ")",
        "-exec",
        "grep",
        "-H",
        ".",
        "{}",
        "+",
    ];
    let out = crate::process::run_capture_timeout(wsl, &args, Duration::from_secs(10))
        .map_err(|e| CoreError::usbipd(format!("Couldn't list USB devices in WSL: {e}")))?;
    Ok(parse_discovery(&out.stdout))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SYSFS: &str = "\
/sys/bus/usb/devices/1-1/idVendor:1050
/sys/bus/usb/devices/1-1/busnum:1
/sys/bus/usb/devices/1-1/devnum:3
/sys/bus/usb/devices/1-1:1.0/bInterfaceClass:03
/sys/bus/usb/devices/1-1:1.0/ep_81/bEndpointAddress:81
/sys/bus/usb/devices/1-1:1.0/ep_81/bmAttributes:03
/sys/bus/usb/devices/1-1:1.0/ep_81/wMaxPacketSize:0008
/sys/bus/usb/devices/1-1:1.1/bInterfaceClass:03
/sys/bus/usb/devices/1-1:1.1/ep_04/bEndpointAddress:04
/sys/bus/usb/devices/1-1:1.1/ep_04/bmAttributes:03
/sys/bus/usb/devices/1-1:1.1/ep_04/wMaxPacketSize:0040
/sys/bus/usb/devices/1-1:1.1/ep_84/bEndpointAddress:84
/sys/bus/usb/devices/1-1:1.1/ep_84/bmAttributes:03
/sys/bus/usb/devices/1-1:1.1/ep_84/wMaxPacketSize:0040
/sys/bus/usb/devices/1-1:1.2/bInterfaceClass:0b
/sys/bus/usb/devices/1-1:1.2/ep_02/bEndpointAddress:02
/sys/bus/usb/devices/1-1:1.2/ep_02/bmAttributes:02
/sys/bus/usb/devices/1-1:1.2/ep_82/bEndpointAddress:82
/sys/bus/usb/devices/1-1:1.2/ep_82/bmAttributes:02
/sys/bus/usb/devices/2-1/idVendor:046d
/sys/bus/usb/devices/2-1/busnum:2
/sys/bus/usb/devices/2-1/devnum:2
/sys/bus/usb/devices/2-1:1.0/bInterfaceClass:03
/sys/bus/usb/devices/2-1:1.0/ep_81/bEndpointAddress:81
/sys/bus/usb/devices/2-1:1.0/ep_81/bmAttributes:03
/sys/bus/usb/devices/2-1:1.0/ep_81/wMaxPacketSize:0040
";

    fn det() -> Detector {
        let mut d = Detector::new();
        d.update_devices(parse_discovery(SYSFS));
        d
    }

    /// A usbmon line with `bytes` as its data words.
    fn line(ev: &str, addr: &str, status: &str, bytes: &[u8]) -> String {
        let words: Vec<String> = bytes.chunks(4).map(|c| c.iter().map(|b| format!("{b:02x}")).collect()).collect();
        format!("ffff9a 123456 {ev} {addr} {status} {} = {}", bytes.len(), words.join(" "))
    }

    #[test]
    fn discovery_finds_only_the_keys_fido_and_smartcard_endpoints() {
        let m = parse_discovery(SYSFS);
        assert_eq!(m.get(&(1, 3, 'I', 'o', 4)), Some(&EpKind::Fido));
        assert_eq!(m.get(&(1, 3, 'I', 'i', 4)), Some(&EpKind::Fido));
        assert_eq!(m.get(&(1, 3, 'B', 'o', 2)), Some(&EpKind::SmartCard));
        assert_eq!(m.get(&(1, 3, 'B', 'i', 2)), Some(&EpKind::SmartCard));
        assert_eq!(m.len(), 4, "the 8-byte OTP keyboard endpoint and the mouse are left out: {m:?}");
    }

    #[test]
    fn usbmon_lines() {
        let l = line("C", "Ii:1:003:4", "0:8", &[1, 2, 3, 4, 0xbb, 0, 1, 2]);
        assert_eq!(parse_usbmon(&l), Some(((1, 3, 'I', 'i', 4), vec![1, 2, 3, 4, 0xbb, 0, 1, 2])));
        assert!(parse_usbmon(&line("C", "Ii:1:003:4", "-2:8", &[1, 2])).is_none(), "failed completion");
        assert!(parse_usbmon(&line("S", "Ii:1:003:4", "-115:8", &[1, 2])).is_none(), "IN submission has no data");
        assert!(parse_usbmon("ffff 1 S Ci:1:003:0 s 80 06 0100 0000 0012 18 <").is_none(), "control transfers ignored");
        assert!(parse_usbmon("garbage").is_none());
        let long = line("C", "Bi:1:003:2", "0", &[0xab; 64]);
        assert_eq!(parse_usbmon(&long).unwrap().1.len(), 32, "never more than 32 bytes kept");
    }

    #[test]
    fn fido2_upneeded_alerts_once_per_request() {
        let mut d = det();
        let t0 = Instant::now();
        let ka = |st: u8| line("C", "Ii:1:003:4", "0:8", &[0xaa, 0xbb, 0xcc, 0xdd, 0xbb, 0, 1, st]);
        assert_eq!(d.feed(&ka(1), t0), None, "PROCESSING is not a touch");
        assert_eq!(d.feed(&ka(2), t0), Some(TouchKind::Fido));
        // Keepalives every 100 ms for the same request: no repeats.
        for i in 1..30 {
            assert_eq!(d.feed(&ka(2), t0 + Duration::from_millis(100 * i)), None);
        }
        // The answer arrives; a later request alerts again.
        let reply = line("C", "Ii:1:003:4", "0:8", &[0xaa, 0xbb, 0xcc, 0xdd, 0x90, 0, 5, 0]);
        assert_eq!(d.feed(&reply, t0 + Duration::from_secs(3)), None);
        assert_eq!(d.feed(&ka(2), t0 + Duration::from_secs(10)), Some(TouchKind::Fido));
        // A continuation packet (bit 7 clear) is never read as a command.
        assert_eq!(
            d.feed(
                &line("C", "Ii:1:003:4", "0:8", &[0xaa, 0xbb, 0xcc, 0xdd, 0x00, 0xbb, 1, 2]),
                t0 + Duration::from_secs(30)
            ),
            None
        );
        // Other devices are ignored.
        assert_eq!(
            d.feed(
                &line("C", "Ii:2:002:1", "0:8", &[0xaa, 0xbb, 0xcc, 0xdd, 0xbb, 0, 1, 2]),
                t0 + Duration::from_secs(40)
            ),
            None
        );
    }

    #[test]
    fn u2f_presence_and_check_only() {
        let mut d = det();
        let t0 = Instant::now();
        let req = |ins: u8, p1: u8| line("S", "Io:1:003:4", "-115:8", &[1, 2, 3, 4, 0x83, 0, 7, 0, ins, p1, 0]);
        let not_yet = line("C", "Ii:1:003:4", "0:8", &[1, 2, 3, 4, 0x83, 0, 2, 0x69, 0x85]);
        // Check-only authenticate (P1=7) never needs a touch.
        assert_eq!(d.feed(&req(2, 7), t0), None);
        assert_eq!(d.feed(&not_yet, t0), None);
        // Enforce-presence authenticate: 0x6985 means "touch me".
        assert_eq!(d.feed(&req(2, 3), t0 + Duration::from_secs(1)), None);
        assert_eq!(d.feed(&not_yet, t0 + Duration::from_secs(1)), Some(TouchKind::U2f));
    }

    #[test]
    fn smartcard_time_extension_after_a_signature() {
        let mut d = det();
        let t0 = Instant::now();
        // PC_to_RDR_XfrBlock, slot 0, seq 5, APDU 00 87 07 9A (PIV GENERAL AUTHENTICATE, key 9A).
        let sign = line("S", "Bo:1:003:2", "-115", &[0x6f, 9, 0, 0, 0, 0, 5, 0, 0, 0, 0x00, 0x87, 0x07, 0x9a]);
        let ext = line("C", "Bi:1:003:2", "0", &[0x80, 0, 0, 0, 0, 0, 5, 0x80, 1, 0]);
        assert_eq!(d.feed(&sign, t0), None);
        assert_eq!(d.feed(&ext, t0 + Duration::from_millis(200)), None, "too early: a normal slow operation");
        assert_eq!(d.feed(&ext, t0 + Duration::from_secs(1)), Some(TouchKind::SmartCard));
        // Management-key authentication (9B) never alerts.
        let mut d = det();
        let mgmt = line("S", "Bo:1:003:2", "-115", &[0x6f, 9, 0, 0, 0, 0, 6, 0, 0, 0, 0x00, 0x87, 0x03, 0x9b]);
        let ext6 = line("C", "Bi:1:003:2", "0", &[0x80, 0, 0, 0, 0, 0, 6, 0x80, 1, 0]);
        assert_eq!(d.feed(&mgmt, t0), None);
        assert_eq!(d.feed(&ext6, t0 + Duration::from_secs(2)), None);
    }

    #[test]
    fn unplugging_forgets_the_key() {
        let mut d = det();
        assert!(d.has_key());
        d.update_devices(HashMap::new());
        assert!(!d.has_key());
        let ka = line("C", "Ii:1:003:4", "0:8", &[1, 2, 3, 4, 0xbb, 0, 1, 2]);
        assert_eq!(d.feed(&ka, Instant::now()), None);
    }

    #[test]
    fn root_commands_are_fixed_argument_lists() {
        assert_eq!(
            root_args("Oracle_9", &["cat", USBMON]),
            vec!["-d", "Oracle_9", "-u", "root", "--exec", "cat", USBMON]
        );
    }
}

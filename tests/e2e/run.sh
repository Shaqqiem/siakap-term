#!/bin/bash
# Runs end-to-end tests against the real app (Linux, Xvfb, tauri-driver). See README.md.
# Usage: tests/e2e/run.sh v016sign.mjs v016rail.mjs ...   (no names: every test)
set -u
E=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$E/../.." && pwd)
W=${E2E_WORK:-$E/.work}
A=${APP:-$ROOT/target/debug/siakap-terminal}
F=$E/fixtures
mkdir -p "$W/shots" "$W/home" "$W/upfolder/proj/src/deep"
export E2E_WORK=$W

# Fixtures made here rather than committed.
cp "$F/upfolder/proj/readme.txt" "$W/upfolder/proj/"
ln -sfn /etc "$W/upfolder/proj/etc-link" # folder uploads must skip links
cp -a "$F/home/." "$W/home/" # a plain "you@workstation:~$ " prompt the tests wait for
[ -s "$W/upfolder/proj/src/deep/blob.bin" ] || head -c 3000000 /dev/urandom > "$W/upfolder/proj/src/deep/blob.bin"
export BLOB_SHA=$(sha256sum "$W/upfolder/proj/src/deep/blob.bin" | cut -c1-64)
for c in sshd_config sshd_kbd_config; do sed "s|^PidFile .*|PidFile $W/$c.pid|" "$F/$c" > "$W/$c"; done
FP=$(ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub | awk '{print $2}')

# Test SSH servers (127.0.0.1:2222, keyboard-interactive on its own port) and a fake serial switch.
pgrep -f "sshd -f $W/sshd_config" >/dev/null || /usr/sbin/sshd -f "$W/sshd_config" -E "$W/sshd.log"
pgrep -f "sshd -f $W/sshd_kbd_config" >/dev/null || /usr/sbin/sshd -f "$W/sshd_kbd_config" -E "$W/sshd-kbd.log"
ls /dev/ttyV0 >/dev/null 2>&1 || (setsid bash -c "while true; do socat PTY,link=/dev/ttyV0,raw,echo=0 EXEC:$F/fakeswitch.sh,pty,setsid,sane,stderr; sleep 0.5; done" >"$W/socat.log" 2>&1 &)
export FAKE_USBIPD_STATE=$W/fk/usbipd FAKE_WSL=$W/fk/wsl FAKE_USBMON=$W/fk/usbmon FAKE_SYSFS=$F/fakesysfs.txt

[ $# -eq 0 ] && set -- $(cd "$E" && ls *.mjs)
OUT=$W/results.txt; : >"$OUT"
for t in "$@"; do
  pgrep Xvfb >/dev/null || { rm -f /tmp/.X99-lock /tmp/.X11-unix/X99; (setsid Xvfb :99 -screen 0 1280x800x24 >/dev/null 2>&1 &); sleep 1.5; }
  pkill -x tauri-driver; pkill -x WebKitWebDriver; sleep 1
  rm -rf "$W/home/.local" "$W/fk" "$W/logtest" "$W/settest" "$W/downto" /tmp/siakap-update
  mkdir -p "$W/fk" "$W/logtest/save" "$W/logtest/auto" "$W/settest/save" "$W/downto" "$W/usb"
  cp "$F/wt.json" "$W/settest/"
  SAVE=$W/logtest/save; OPEN=$F/wt.json; V=""; USB=""; UNPROXY=()
  ARGS=("$A" "$W/shots" "$FP") # most tests: app, screenshot folder, test server's key fingerprint
  case "$t" in
    v016sign.mjs) OPEN=$F/sig/current.siakap-plugin ;;
    v016proxy.mjs) OPEN=$F/allproxy.js; ARGS=("$A" "$W/shots" "$F/pacdir") ;;
    v016rail.mjs) OPEN=$F/allproxy.js ;;
    v016mon.mjs) OPEN=$F/mon/monitor.js ;;
    v016moba.mjs) OPEN=$F/mobauser/sessions.mxtsessions; ARGS=("$A" "$W/shots" "$F/mobauser/macros.mxtmacros") ;;
    macros2.mjs) ARGS=("$A" "$W/shots" "$F/plugin-backup.json") ;;
    v0112key.mjs | v098keybtn.mjs) ARGS=("$A" "$W/shots" with) ;; # the fake usbipd and wsl are installed
    settings.mjs) SAVE=$W/settest/save; ARGS=("$A" "$W/settest" "$W/shots") ;;
    logs.mjs) ARGS=("$A" "$W/logtest") ;;
    report.mjs) ARGS=("$A" "$W/logtest/save") ;;
    nopw.mjs | remember.mjs) ARGS=("$A" "$W/home/.local/share/dev.siakap.terminal") ;;
    v090b.mjs) SAVE=$W/downto ;;
    selfupdate.mjs) V=0.6.0 ;;
    v090d.mjs | sysnotify.mjs) USB=$W/usb ;;
    v019market.mjs) UNPROXY=(-u HTTPS_PROXY -u https_proxy -u HTTP_PROXY -u http_proxy -u ALL_PROXY -u all_proxy) ;; # its fake GitHub runs on this PC
  esac
  (cd "$W/home" && HOME=$W/home SHELL=/bin/bash DISPLAY=:99 SIAKAP_TEST_VERSION=$V SIAKAP_TEST_REMEMBER=1 SIAKAP_TEST_PLUGINS=1 \
    SIAKAP_TEST_SAVE_DIR=$SAVE SIAKAP_TEST_LOG_DIR=$W/logtest/auto SIAKAP_TEST_OPEN_FILE=$OPEN SIAKAP_TEST_OPEN_FOLDER=$W/upfolder/proj \
    SIAKAP_TEST_PLUGIN_KEY=$(cat "$F/sig/pub.txt") SIAKAP_TEST_USB_SYSFS=$USB PATH=$F/fakebin:$PATH \
    env "${UNPROXY[@]}" setsid tauri-driver >"$W/driver.log" 2>&1 &)
  sleep 2
  t0=$(date +%s)
  (cd "$E" && SIAKAP_TEST_USB_SYSFS=$USB DISPLAY=:99 timeout 400 node "$t" "${ARGS[@]}" >"$W/run-$t.log" 2>&1); rc=$?
  echo "== $t: rc=$rc $(grep -c PASS "$W/run-$t.log") pass $(($(date +%s) - t0))s $(grep -m1 -E '^Error|Error:' "$W/run-$t.log")" | tee -a "$OUT"
done
pkill -x tauri-driver
! grep -q "rc=[1-9]" "$OUT"

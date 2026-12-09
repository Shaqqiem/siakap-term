# End-to-end tests

These scripts drive the real app through WebDriver: they create a vault, lock and unlock, connect over SSH,
use SFTP, install plugins, run workspaces and more. Each prints `PASS ...` lines and exits non-zero on failure.

They don't run in CI (that needs a Linux desktop session). Run them before a release.

## Requirements (Linux)

- `Xvfb`, `tauri-driver` (`cargo install tauri-driver --locked`) and WebKitWebDriver
- `openssh-server` and `socat`
- a local user `siakaptest` with password `Test-pass-123`, for the SSH and SFTP tests (the runner starts
  test SSH servers on 127.0.0.1 from `fixtures/sshd_config` and `fixtures/sshd_kbd_config`)
- `ADMIN_PW` set in the environment, for the tests that use the admin panel (`v0100anim`, `v0110`)

## Run

```bash
npm run build && cargo build -p siakap-terminal --features tauri/custom-protocol
tests/e2e/run.sh v016sign.mjs v016rail.mjs   # some tests
tests/e2e/run.sh                              # all of them
```

Results go to `tests/e2e/.work/results.txt`, with one log per test (`run-<name>.log`) and screenshots in
`.work/shots/`. Set `E2E_WORK` to use another folder and `APP` to test another build.

The app runs with test switches (`SIAKAP_TEST_*`); most of them only work in debug builds.
`fixtures/sig/` holds plugins signed with a test key whose public half is `fixtures/sig/pub.txt`; the private
key is not in the repository.

## Known failures (December 2026)

45 of 58 pass on a plain Linux setup. The others need more, or are out of date:

- `v0110`, `v0100anim`: need `ADMIN_PW`.
- `selfupdate`, `selfupdate2`: download a real release from GitHub.
- `v098keybtn`, `v0112key`, `v090d`: expect the Key button, which only shows on Windows.
- `glass`, `themeed`, `report`, `v0101token`, `v0120`, `v081`: written for an older interface (settings layout,
  theme list); they failed the same way before they moved here. Update them when you next touch those parts.

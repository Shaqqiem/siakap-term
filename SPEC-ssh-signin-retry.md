# Spec Delta: SSH sign-in when the agent uses up the server's tries

Status: implemented

## Objective

Follow-up to commits `ae122c3` and `b95e89a` (not yet released). Two gaps found in review:

1. With **Auth method: Auto** and **no saved password**, a user whose SSH agent (Windows OpenSSH agent or
   Pageant) holds more keys than the server allows still can't sign in. The server hangs up with "Too many
   authentication failures" before Siakap reaches the password step, so the password prompt never appears.
2. The retry that fixes this for sessions *with* a saved password has no test in the repo. If it breaks
   (for example, russh changes its error text), "Channel send error" comes back unnoticed.

Who it's for: anyone with several keys in their agent who connects with Auto, including quick connect, where
no password is saved.

## Current Behavior

`SshConnection::connect` (`core/src/ssh.rs`), after `authenticate` fails:

| Hang-up during sign-in? | Auth | Saved password | Jump host | Today |
|---|---|---|---|---|
| yes | Auto | yes | no | reconnect once with Password only → signs in |
| yes | Auto | **no** | no | error "The server closed the connection: Too many authentication failures" |
| yes | any other | any | any | error with the server's reason |
| no | any | any | any | the error `authenticate` returned, unchanged |

The web view (`src/tabs.ts:1144`) already answers a `passwordRequired` error by asking for the password and
connecting again with it.

## New Behavior (revised after review: "No key. First use password")

1. **Auto with a saved password tries the password first**, before the agent and the key file.
   - Signed in → done.
   - The server asks for a second step (partial success or keyboard-interactive) → go straight to that step,
     as today. No keys are tried in between.
   - Rejected → try the agent and the key file. If they also fail, say "the password was rejected".
2. **Auto without a saved password**, when the server hangs up during sign-in → return
   `CoreError::PasswordRequired`. The app asks for the password and connects again; the password then goes
   first (rule 1). This works through jump hosts too, because the app makes a fresh connection.
3. The reconnect added in `b95e89a` is removed, along with its jump-host `shortcut:` comment: rule 1 makes it
   unnecessary.

## Success Criteria

1. **Hermetic test** (`core/src/ssh.rs` tests, in-process russh server that records each sign-in method it
   sees): Auto with a key file and a saved password → the server sees `password` first and the sign-in works.
   It fails on the current code, where the key goes first.
2. **Live test** in `core/tests/ssh_live.rs`, skipped unless `SIAKAP_TEST_SSH` and `SIAKAP_TEST_SSH_AGENT` are
   both set. Against real OpenSSH (default `MaxAuthTries 6`) with an agent holding 7+ unrelated keys:
   - Auto + correct password → signs in.
   - Auto + no password → `PasswordRequired`.
3. **Must not change:** Password, Key and Agent sessions. Auto without a saved password still tries the agent
   (and its security keys) first. No reconnect loops. Never put the password in an error or a log.
4. `cargo test -p siakap-core` and `cargo clippy -p siakap-core --all-targets` pass with no warnings.

## Boundaries (deltas from CLAUDE.md)

- Always: change only `core/src/ssh.rs` and `core/tests/ssh_live.rs`, plus a CHANGELOG line at release.
- Ask first: any other change to the order of sign-in methods.
- Never: log the password or put it in an error message.

## Out of Scope (Deferred)

- Limiting how many agent keys Siakap offers: picking the right key is more work, and the retry already covers it.
- A Windows CI job that runs the live test against a real agent: CI workflow changes need your approval.

## Decisions

- Password first with Auto when one is saved (owner, in review).
- Live test: gated on `SIAKAP_TEST_SSH_AGENT=1`; the runner starts the agent with 7+ keys.

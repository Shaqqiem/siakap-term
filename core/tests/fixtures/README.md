# Synthetic legacy-format vault fixtures

These are public, test-only vectors, independently generated from the original
v0.11.6 `core/src/model.rs` and `core/src/vault.rs` schema and crypto envelope.
They were NOT exported by the original application. No real credentials, private
keys, vault contents or infrastructure were used. All host names end in `.invalid`.
The fixture password and raw synthetic device key are public by design and must
never be used for a production vault. Fixed salts/nonces are for this fixture only.

The current Rust reader/writer is exercised by `core/tests/vault_migration.rs`:
password open/update/reopen, device-key open/update/reopen, metadata defaults and
legacy backup import/export. `remember.json`/Windows DPAPI, original-binary upgrade,
and full native execution must still be tested on Windows.

Reproduce the exact bytes with the optional developer-only
`python scripts/generate-legacy-vault-fixtures.py --verify` (requires locally
installed argon2-cffi and libsodium). This is not an application dependency.
The normal Rust test requires neither Python nor libsodium. The generator verifies
its own independent encryption/decryption and rejection of changed AAD.

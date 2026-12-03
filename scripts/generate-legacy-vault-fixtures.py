#!/usr/bin/env python3
"""Developer-only, independent fixture generator for the v0.11.6 vault format.

Requires local argon2-cffi and libsodium. No network, real credentials, app
runtime changes, or production data. Fixed salts/nonces and public test keys
are intentional ONLY for deterministic fixtures. Never use for a real vault.
"""
import argparse
import base64
import ctypes as C
import ctypes.util
import hashlib
import json
from pathlib import Path
from argon2.low_level import Type, hash_secret_raw

OUT = Path(__file__).resolve().parent.parent / 'core/tests/fixtures'
PASSWORD = b'siakap public fixture password'
DEVICE_PASSWORD = b'siakap public fixture device password'
SESSION_PASSWORD = 'synthetic-session-password-not-a-real-secret'
TOKEN = 'synthetic-updater-token-not-a-real-secret'
B64 = lambda b: base64.b64encode(b).decode('ascii')
M, T, P = 8192, 1, 1


def json_bytes(obj):
    return (json.dumps(obj, ensure_ascii=False, sort_keys=True, indent=2) + '\n').encode('utf-8')


def legacy_data(passwordless):
    # Fields use the original core/src/model.rs serde camelCase names.
    # Optional omitted fields are supplied by the original model defaults.
    algo = b'ssh-ed25519'
    public = len(algo).to_bytes(4, 'big') + algo + (32).to_bytes(4, 'big') + bytes(range(32))
    fingerprint = 'SHA256:' + B64(hashlib.sha256(public).digest()).rstrip('=')
    return {
        'sessions': [
            {'id': 'fixture-jump', 'name': 'Test jump', 'kind': 'ssh', 'folder': 'Test',
             'host': 'jump.example.invalid', 'port': 2222, 'user': 'fixture-user', 'auth': 'agent'},
            {'id': 'fixture-ssh', 'name': 'Test router', 'kind': 'ssh', 'folder': 'Test',
             'host': 'router.example.invalid', 'port': 22, 'user': 'fixture-user', 'auth': 'password',
             'jumpSession': 'fixture-jump', 'postConnectMacro': 'fixture-macro',
             'startupScript': 'show version', 'startupEnabled': True,
             'forwards': [{'kind': 'local', 'bindHost': '127.0.0.1', 'bindPort': 12222,
                           'destHost': 'example.invalid', 'destPort': 22, 'enabled': True}]},
            {'id': 'fixture-local', 'name': 'Local shell', 'kind': 'local', 'shell': 'pwsh'},
            {'id': 'fixture-serial', 'name': 'Serial console', 'kind': 'serial',
             'serial': {'port': 'COM42', 'baud': 115200, 'dataBits': 8, 'parity': 'none', 'stopBits': 1, 'flow': 'none'}},
        ],
        'folders': ['Test'], 'macroFolders': ['Checks'],
        'macros': [{'id': 'fixture-macro', 'name': 'Read status', 'folder': 'Checks',
                    'script': 'show interfaces {{port}}', 'editBeforeRun': True,
                    'parameterDefaults': {'port': '1'}, 'warning': 'Review target', 'warningLevel': 'caution'}],
        'knownHosts': [{'host': 'router.example.invalid', 'port': 22, 'keyType': 'ssh-ed25519',
                        'fingerprint': fingerprint, 'publicKey': 'ssh-ed25519 ' + B64(public), 'added': 1234567890}],
        'settings': {'fontSize': 17, 'scrollback': 12345, 'uiScale': 125,
                     'themeName': 'Fixture theme', 'startupAction': 'nothing',
                     'keybindings': {'newTab': 'Alt+T'},
                     'customThemes': [{'name': 'Fixture theme', 'background': '#101820',
                                       'foreground': '#f0f0f0', 'accent': '#40a0c0',
                                       'ui': {'panel': '#202830'}}]},
        'secrets': {'fixture-ssh': {'password': SESSION_PASSWORD}},
        'passwordless': passwordless, 'githubToken': TOKEN,
    }


def fixtures():
    lib_path = ctypes.util.find_library('sodium')
    if not lib_path:
        raise RuntimeError('A local libsodium library is required to regenerate the test vectors.')
    lib = C.CDLL(lib_path)
    assert lib.sodium_init() >= 0
    enc = lib.crypto_aead_xchacha20poly1305_ietf_encrypt
    dec = lib.crypto_aead_xchacha20poly1305_ietf_decrypt
    enc.argtypes = [C.c_void_p, C.POINTER(C.c_ulonglong), C.c_void_p, C.c_ulonglong,
                    C.c_void_p, C.c_ulonglong, C.c_void_p, C.c_void_p, C.c_void_p]
    dec.argtypes = [C.c_void_p, C.POINTER(C.c_ulonglong), C.c_void_p, C.c_void_p,
                    C.c_ulonglong, C.c_void_p, C.c_ulonglong, C.c_void_p, C.c_void_p]
    enc.restype = dec.restype = C.c_int
    for device, password, salt, nonce in [
        (False, PASSWORD, bytes(range(16)), bytes(range(24))),
        (True, DEVICE_PASSWORD, bytes(range(16, 32)), bytes(range(24, 48))),
    ]:
        name = 'device' if device else 'password'
        key = hash_secret_raw(password, salt, T, M, P, 32, Type.ID, version=19)
        header = {'alg': 'argon2id', 'm': M, 't': T, 'p': P, 'salt': B64(salt)}
        aad = f'siakap-vault|v1|argon2id|m={M}|t={T}|p={P}|{B64(salt)}'.encode('ascii')
        plain = json_bytes(legacy_data(device))
        ciphertext = C.create_string_buffer(len(plain) + 16)
        n = C.c_ulonglong()
        assert enc(ciphertext, C.byref(n), plain, len(plain), aad, len(aad), None, nonce, key) == 0
        ct = ciphertext.raw[:n.value]
        result = C.create_string_buffer(len(plain))
        assert dec(result, C.byref(n), None, ct, len(ct), aad, len(aad), nonce, key) == 0
        assert result.raw[:n.value] == plain
        # Prove the independent fixture is authenticated, not just encrypted.
        assert dec(result, C.byref(n), None, ct, len(ct), aad + b'!', len(aad) + 1, nonce, key) == -1
        yield f'legacy-0.11.6-{name}.json', json_bytes({'version': 1, 'kdf': header, 'nonce': B64(nonce), 'ciphertext': B64(ct)})
        if device:
            yield 'legacy-0.11.6-device-key.b64', (B64(salt + key) + '\n').encode('ascii')


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--verify', action='store_true', help='compare deterministic bytes instead of overwriting fixtures')
    args = p.parse_args()
    for filename, content in fixtures():
        path = OUT / filename
        if args.verify:
            assert path.read_bytes() == content, f'{filename}: fixture mismatch'
        else:
            OUT.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
        print(f'{filename}: {len(content)} bytes; SHA-256 {hashlib.sha256(content).hexdigest()}')
    print('Independent Argon2id/XChaCha20-Poly1305 generation, decrypt and AAD rejection passed.')

if __name__ == '__main__':
    main()

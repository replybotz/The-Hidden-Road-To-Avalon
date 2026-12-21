#!/usr/bin/env python3
"""Deploy only changed, explicitly allowlisted Avalon static files over SFTP."""

import base64
import errno
import hashlib
import hmac
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import socket
import stat
import sys
import uuid

# Publish the primary entry page last. No repository internals are deployable.
FILES = (
    "LICENSE", "THIRD-PARTY-NOTICES.txt", "README.md",
    "roadmap.html", "Avalon-VR.html", "index.html",
)
REQUIRED_SITE_FILES = ("index.html", "Avalon-VR.html")
CHUNK = 1024 * 1024
TITLE = re.compile(rb"<title>\s*The Hidden Road to Avalon(?: VR)?\s*</title>", re.I)


def sha256(stream):
    digest = hashlib.sha256()
    for chunk in iter(lambda: stream.read(CHUNK), b""):
        digest.update(chunk)
    return digest.hexdigest()


def local_hash(path):
    with path.open("rb") as f:
        return sha256(f)


def fingerprint(key):
    return "SHA256:" + base64.b64encode(
        hashlib.sha256(key.asbytes()).digest()
    ).decode("ascii").rstrip("=")


def check_fingerprint(key, expected):
    return any(hmac.compare_digest(fingerprint(key), value) for value in expected)


def config_from_env(env):
    required = [
        "AVALON_SFTP_HOST", "AVALON_SFTP_USERNAME", "AVALON_SFTP_PASSWORD",
        "AVALON_SFTP_REMOTE_DIR", "AVALON_SFTP_HOST_KEY_SHA256",
    ]
    missing = [k for k in required if not env.get(k)]
    if missing:
        raise ValueError("Missing repository secrets: " + ", ".join(missing))
    remote = env["AVALON_SFTP_REMOTE_DIR"].strip()
    path = PurePosixPath(remote)
    if not path.is_absolute() or str(path) in ("/", "//") or ".." in path.parts:
        raise ValueError("Remote directory must be the exact absolute Avalon site directory, not root.")
    host = env["AVALON_SFTP_HOST"].strip()
    if not host or "://" in host or "/" in host or any(c.isspace() for c in host):
        raise ValueError("SFTP host must be a hostname or IP address, not a URL.")
    port = int(env.get("AVALON_SFTP_PORT") or "22")
    if not 1 <= port <= 65535:
        raise ValueError("Invalid SFTP port.")
    fingerprints = tuple(x.rstrip("=") for x in env["AVALON_SFTP_HOST_KEY_SHA256"].split())
    if not fingerprints or any(not re.fullmatch(r"SHA256:[A-Za-z0-9+/]{43}", x) for x in fingerprints):
        raise ValueError("Use the trusted server host-key SHA256 fingerprint (SHA256:...).")
    key_type = env.get("AVALON_SFTP_HOST_KEY_TYPE", "").strip()
    dry_run = env.get("AVALON_DEPLOY_DRY_RUN", "true").lower()
    if dry_run not in ("true", "false"):
        raise ValueError("AVALON_DEPLOY_DRY_RUN must be true or false.")
    return {
        "host": host, "port": port, "username": env["AVALON_SFTP_USERNAME"],
        "password": env["AVALON_SFTP_PASSWORD"], "remote": remote,
        "fingerprints": fingerprints, "key_type": key_type, "dry_run": dry_run == "true",
    }


def regular_remote(sftp, name):
    try:
        attrs = sftp.lstat(name)
    except OSError as exc:
        if exc.errno == errno.ENOENT:
            return None
        raise
    if attrs.st_mode is None or not stat.S_ISREG(attrs.st_mode):
        raise RuntimeError(f"Refusing non-regular remote file: {name}")
    return attrs


def remote_hash(sftp, name):
    attrs = regular_remote(sftp, name)
    if attrs is None:
        return None, None
    with sftp.open(name, "rb") as f:
        return sha256(f), stat.S_IMODE(attrs.st_mode)


def verify_existing_site(sftp):
    # Guard against a valid account with the wrong website directory.
    for name in REQUIRED_SITE_FILES:
        if regular_remote(sftp, name) is None:
            raise RuntimeError(f"Wrong site directory or missing existing game: {name}")
        with sftp.open(name, "rb") as f:
            if not TITLE.search(f.read(256 * 1024)):
                raise RuntimeError(f"Existing file is not a recognized Avalon page: {name}")


def build_plan(sftp, root):
    verify_existing_site(sftp)
    plan = []
    for name in FILES:
        path = root / name
        if path.is_symlink() or not path.is_file():
            raise RuntimeError(f"Missing or non-regular local deployable file: {name}")
        after = local_hash(path)
        before, mode = remote_hash(sftp, name)
        if before == after:
            print(f"UNCHANGED {name}")
        else:
            print(f"{'ADD' if before is None else 'UPDATE'} {name} ({path.stat().st_size} bytes)")
            plan.append((name, path, before, after, mode if mode is not None else 0o644))
    return plan


def deploy(sftp, root, dry_run=True):
    plan = build_plan(sftp, root)
    print(f"{'Dry run: would upload' if dry_run else 'Upload plan:'} {len(plan)} file(s).")
    if dry_run or not plan:
        return len(plan)

    temporary = {}
    try:
        # Stage and hash-check every changed file before touching live paths.
        for name, path, before, after, mode in plan:
            staged = f".avalon-deploy-{uuid.uuid4().hex}-{name}"
            with sftp.open(staged, "wx") as dest:
                temporary[name] = staged
                with path.open("rb") as src:
                    shutil.copyfileobj(src, dest, CHUNK)
            sftp.chmod(staged, mode)
            actual, _ = remote_hash(sftp, staged)
            if actual != after:
                raise RuntimeError(f"Staged upload hash mismatch: {name}")
            print(f"VERIFIED STAGED {name}")

        # Avoid replacing files changed externally since the initial comparison.
        for name, _, before, _, _ in plan:
            current, _ = remote_hash(sftp, name)
            if current != before:
                raise RuntimeError(f"Remote file changed during deployment; stopping: {name}")

        # OpenSSH POSIX rename replaces each file atomically. Never delete a
        # live file to emulate an overwrite when the server lacks this feature.
        for name, _, _, after, _ in plan:
            sftp.posix_rename(temporary[name], name)
            del temporary[name]
            actual, _ = remote_hash(sftp, name)
            if actual != after:
                raise RuntimeError(f"Published file hash mismatch: {name}")
            print(f"PUBLISHED {name}")

        print(f"Deployment complete: {len(plan)} verified file(s).")
        return len(plan)
    finally:
        # Remove only temporary files created by this process, not site content.
        for name, staged in temporary.items():
            try:
                sftp.remove(staged)
            except OSError:
                print(f"Warning: could not clean up staging file for {name}.", file=sys.stderr)


def connect_and_deploy(config, root):
    import paramiko

    with socket.create_connection((config["host"], config["port"]), timeout=20) as sock:
        with paramiko.Transport(sock) as transport:
            transport.banner_timeout = 20
            transport.auth_timeout = 30
            options = transport.get_security_options()
            kind = config["key_type"]
            if kind:
                # RSA SHA-2 is the host-key signature algorithm for an ssh-rsa key.
                choices = ("rsa-sha2-512", "rsa-sha2-256") if kind == "ssh-rsa" else (kind,)
                allowed = tuple(k for k in choices if k in options.key_types)
                if not allowed:
                    raise ValueError("Unknown or unsupported trusted host-key algorithm.")
                options.key_types = allowed
            transport.start_client(timeout=25)
            key = transport.get_remote_server_key()
            if not check_fingerprint(key, config["fingerprints"]):
                raise RuntimeError(
                    "Server host-key fingerprint did not match. "
                    "No credentials sent. Verify the trusted host key and algorithm with your provider."
                )
            # Password is sent only after verifying server identity.
            transport.auth_password(config["username"], config["password"])
            if not transport.is_authenticated():
                raise RuntimeError("SFTP authentication did not complete.")
            with paramiko.SFTPClient.from_transport(transport) as sftp:
                sftp.get_channel().settimeout(120)
                sftp.chdir(config["remote"])
                return deploy(sftp, root, config["dry_run"])


def main():
    try:
        config = config_from_env(os.environ)
        connect_and_deploy(config, Path(__file__).resolve().parents[1])
    except (ValueError, RuntimeError) as exc:
        # Our own validation messages contain no credentials.
        print(f"Deployment stopped: {exc}", file=sys.stderr)
        return 1
    except Exception as exc:
        # Avoid disclosing connection identifiers or credentials from library errors.
        print(f"Deployment stopped ({type(exc).__name__}). Check SFTP connectivity, "
              "credentials, permissions, and POSIX rename support.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

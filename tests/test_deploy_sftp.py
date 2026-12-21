import errno
import hashlib
import io
import stat
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from deploy_sftp import FILES, config_from_env, fingerprint, check_fingerprint, deploy


class Writer(io.BytesIO):
    def __init__(self, server, name):
        super().__init__()
        self.server = server
        self.name = name

    def close(self):
        if not self.closed:
            self.server.files[self.name] = self.getvalue()
        super().close()


class FakeSFTP:
    def __init__(self, files):
        self.files = dict(files)
        self.modes = {name: stat.S_IFREG | 0o644 for name in files}
        self.writes = []
        self.renamed = []
        self.removed = []
        self.corrupt = False
        self.fail_rename = False

    def lstat(self, name):
        if name not in self.files:
            raise FileNotFoundError(errno.ENOENT, "missing", name)
        return SimpleNamespace(st_mode=self.modes.get(name, stat.S_IFREG | 0o600))

    def open(self, name, mode):
        if mode == "rb":
            value = self.files[name]
            if self.corrupt and name.startswith(".avalon-deploy-"):
                value += b"corrupted"
            return io.BytesIO(value)
        if mode != "wx" or name in self.files:
            raise AssertionError("Non-exclusive or invalid remote write")
        self.writes.append(name)
        self.files[name] = b""
        return Writer(self, name)

    def chmod(self, name, mode):
        self.modes[name] = stat.S_IFREG | mode

    def posix_rename(self, source, name):
        if self.fail_rename:
            raise OSError("atomic replacement unsupported")
        self.renamed.append(name)
        self.files[name] = self.files.pop(source)
        self.modes[name] = self.modes.pop(source)

    def remove(self, name):
        self.removed.append(name)
        del self.files[name]


class DeploymentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.local = {name: ("new " + name).encode() for name in FILES}
        for name in ("index.html", "Avalon-VR.html"):
            self.local[name] = b"<title>The Hidden Road to Avalon</title>new"
        for name, data in self.local.items():
            (self.root / name).write_bytes(data)
        old = dict(self.local)
        old["index.html"] = b"<title>The Hidden Road to Avalon</title>old"
        old["Avalon-VR.html"] = b"<title>The Hidden Road to Avalon VR</title>old"
        old["README.md"] = b"old README"
        old["unrelated.html"] = b"leave me alone"
        self.sftp = FakeSFTP(old)
        self.before = dict(old)

    def test_dry_run_never_writes(self):
        self.assertEqual(deploy(self.sftp, self.root), 3)
        self.assertEqual(self.sftp.files, self.before)
        self.assertFalse(self.sftp.writes or self.sftp.renamed or self.sftp.removed)

    def test_only_changed_files_and_main_last(self):
        self.assertEqual(deploy(self.sftp, self.root, False), 3)
        self.assertEqual(self.sftp.renamed, ["README.md", "Avalon-VR.html", "index.html"])
        self.assertEqual(self.sftp.files["unrelated.html"], b"leave me alone")
        self.assertEqual({k: self.sftp.files[k] for k in FILES}, self.local)
        self.assertFalse(any(k.startswith(".avalon-deploy-") for k in self.sftp.files))
        writes = len(self.sftp.writes)
        self.assertEqual(deploy(self.sftp, self.root, False), 0)
        self.assertEqual(len(self.sftp.writes), writes)

    def test_corrupt_stage_leaves_live_unchanged(self):
        self.sftp.corrupt = True
        with self.assertRaisesRegex(RuntimeError, "hash mismatch"):
            deploy(self.sftp, self.root, False)
        self.assertFalse(self.sftp.renamed)
        self.assertEqual(self.sftp.files, self.before)

    def test_no_destructive_rename_fallback(self):
        self.sftp.fail_rename = True
        with self.assertRaises(OSError):
            deploy(self.sftp, self.root, False)
        self.assertEqual(self.sftp.files, self.before)
        self.assertTrue(all(n.startswith(".avalon-deploy-") for n in self.sftp.removed))

    def test_wrong_directory_rejected(self):
        self.sftp.files["index.html"] = b"<title>Other website</title>"
        with self.assertRaisesRegex(RuntimeError, "not a recognized Avalon page"):
            deploy(self.sftp, self.root, False)
        self.assertFalse(self.sftp.writes)

    def test_symlink_refused(self):
        self.sftp.modes["README.md"] = stat.S_IFLNK | 0o777
        with self.assertRaisesRegex(RuntimeError, "non-regular"):
            deploy(self.sftp, self.root, False)
        self.assertFalse(self.sftp.writes)

    def test_missing_optional_document_added(self):
        del self.sftp.files["LICENSE"]
        self.assertEqual(deploy(self.sftp, self.root, False), 4)
        self.assertEqual(self.sftp.files["LICENSE"], self.local["LICENSE"])


class ConfigTests(unittest.TestCase):
    def test_host_identity(self):
        key = SimpleNamespace(asbytes=lambda: b"example test host key")
        trusted = fingerprint(key)
        self.assertTrue(check_fingerprint(key, [trusted]))
        self.assertFalse(check_fingerprint(key, ["SHA256:" + "a" * 43]))

    def test_missing_secrets_fail_closed(self):
        with self.assertRaisesRegex(ValueError, "Missing repository secrets"):
            config_from_env({})

    def test_default_dry_run_and_port(self):
        env = {
            "AVALON_SFTP_HOST": "example.invalid",
            "AVALON_SFTP_USERNAME": "test",
            "AVALON_SFTP_PASSWORD": "example-only",
            "AVALON_SFTP_REMOTE_DIR": "/example/avalon",
            "AVALON_SFTP_HOST_KEY_SHA256": "SHA256:" + "a" * 43,
        }
        self.assertTrue(config_from_env(env)["dry_run"])
        self.assertEqual(config_from_env(env)["port"], 22)
        env["AVALON_SFTP_REMOTE_DIR"] = "/"
        with self.assertRaisesRegex(ValueError, "absolute Avalon site directory"):
            config_from_env(env)


if __name__ == "__main__":
    unittest.main()

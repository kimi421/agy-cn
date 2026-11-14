import hashlib
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POWERSHELL = shutil.which("powershell.exe")
sha = lambda data: hashlib.sha256(data).hexdigest()


@unittest.skipUnless(POWERSHELL, "PowerShell installation tests run on Windows")
class InstallTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="agy-install-")
        self.root = Path(self.temp.name)
        self.install, self.profile, self.build = [self.root / name for name in ("app", "profile", "build")]
        (self.install / "resources/bin").mkdir(parents=True)
        self.profile.mkdir()
        self.build.mkdir()
        self.asar = self.install / "resources/app.asar"
        self.ui = self.profile / "zh_cn_ui_main.js"
        self.asar.write_bytes(b"original app")
        self.ui.write_bytes(b"previous UI")
        (self.install / "resources/bin/language_server.exe").write_bytes(b"server")
        (self.build / "app.asar").write_bytes(b"patched app")
        (self.build / "zh_cn_ui_main.js").write_bytes(b"translated UI")
        manifest = {"version": "2.32.1", "originalAsarSha256": sha(b"original app"),
                    "patchedAsarSha256": sha(b"patched app"), "translatedUiSha256": sha(b"translated UI"),
                    "languageServerSha256": sha(b"server")}
        (self.build / "patch-manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

    def tearDown(self):
        self.temp.cleanup()

    def run_installer(self, *extra):
        return subprocess.run([POWERSHELL, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ROOT / "scripts/install.ps1"),
                               "-InstallDir", str(self.install), "-UserDataDir", str(self.profile), "-BuildDir", str(self.build), *extra],
                              capture_output=True, text=True, errors="replace")

    def test_install_repeat_and_restore_preserve_previous_files(self):
        installed = self.run_installer()
        self.assertEqual(installed.returncode, 0, installed.stderr)
        self.assertEqual(self.asar.read_bytes(), b"patched app")
        self.assertEqual(self.ui.read_bytes(), b"translated UI")
        self.assertEqual(self.run_installer().returncode, 0)
        restored = self.run_installer("-Restore")
        self.assertEqual(restored.returncode, 0, restored.stderr)
        self.assertEqual(self.asar.read_bytes(), b"original app")
        self.assertEqual(self.ui.read_bytes(), b"previous UI")

    def test_restore_refuses_to_overwrite_an_application_update(self):
        self.assertEqual(self.run_installer().returncode, 0)
        self.asar.write_bytes(b"new app version")
        result = self.run_installer("-Restore")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("fingerprint mismatch", result.stderr)
        self.assertEqual(self.asar.read_bytes(), b"new app version")

    def test_tampered_staged_files_do_not_change_the_application(self):
        (self.build / "zh_cn_ui_main.js").write_bytes(b"tampered")
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("fingerprint mismatch", result.stderr)
        self.assertEqual(self.asar.read_bytes(), b"original app")
        self.assertEqual(self.ui.read_bytes(), b"previous UI")


if __name__ == "__main__":
    unittest.main()

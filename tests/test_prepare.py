import io
import json
import struct
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import prepare


class LocaleHookTests(unittest.TestCase):
    def test_versioned_local_script(self):
        original = "electron_1.protocol.registerSchemesAsPrivileged([\n]);\nfunction register() {}"
        hook = prepare.build_scheme(original, "2247c7df" + "0" * 56, "1" * 64, "2.41.1").decode()
        self.assertIn("http://127.0.0.1:*/main.js*", hook)
        self.assertIn(r"main\.js(?:\?v=2247c7df)?$/", hook)
        self.assertIn("require('http').get", hook)


def archive_fixture():
    header = {"files": {
        "module.js": {"offset": "0", "size": 3},
        "keep.txt": {"offset": "3", "size": 4},
        "native.node": {"unpacked": True, "size": 9},
    }}
    encoded = json.dumps(header).encode()
    payload = struct.pack("<I", len(encoded)) + encoded
    payload += b"\0" * (-len(payload) % 4)
    pickle = struct.pack("<I", len(payload)) + payload
    return struct.pack("<II", 4, len(pickle)) + pickle + b"oldkeep"


class PrepareTests(unittest.TestCase):
    def test_append_preserves_other_files_and_unpacked_metadata(self):
        original = archive_fixture()
        result = prepare.replace_entry(original, "module.js", b"new contents")
        header, data = prepare.read_asar(result)
        self.assertEqual(prepare.read_entry(header, data, "module.js"), b"new contents")
        self.assertEqual(prepare.read_entry(header, data, "keep.txt"), b"keep")
        self.assertEqual(header["files"]["keep.txt"]["offset"], "3")
        self.assertTrue(header["files"]["native.node"]["unpacked"])
        self.assertEqual(header["files"]["module.js"]["integrity"]["hash"], prepare.digest(b"new contents"))

    def test_invalid_archive_and_unpacked_reads_are_rejected(self):
        with self.assertRaises(ValueError):
            prepare.read_asar(b"bad")
        header, data = prepare.read_asar(archive_fixture())
        with self.assertRaises(ValueError):
            prepare.read_entry(header, data, "native.node")

    def test_embedded_zip_requires_matching_digest_and_valid_crc(self):
        content = b"synthetic javascript"
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("main.js", content)
        with tempfile.TemporaryDirectory(prefix="agy-extract-") as directory:
            binary = Path(directory) / "binary"
            binary.write_bytes(b"synthetic binary prefix" + stream.getvalue() + b"suffix")
            self.assertEqual(prepare.extract_ui(binary, prepare.digest(content)), content)
            with self.assertRaises(ValueError):
                prepare.extract_ui(binary, prepare.digest(b"different"))
            changed = bytearray(binary.read_bytes())
            changed[changed.index(b"PK\x03\x04") + 14] ^= 1
            binary.write_bytes(changed)
            with self.assertRaises(ValueError):
                prepare.extract_ui(binary, prepare.digest(content))

    def test_scheme_insertion_preserves_existing_logic(self):
        original = "const electron_1 = require('electron');\nfunction register() {\n    electron_1.protocol.registerSchemesAsPrivileged([\n    ]);\n}\nfunction handle() {\n    keepOriginalHandlers();\n}\n"
        result = prepare.build_scheme(original, "0" * 64, "1" * 64, "2.33.0").decode()
        self.assertIn("keepOriginalHandlers();", result)
        self.assertIn("'agy-ui'", result)
        self.assertIn("0" * 64, result)
        self.assertIn("getVersion() !== '2.33.0'", result)
        with self.assertRaises(ValueError):
            prepare.build_scheme("different module", "0" * 64, "1" * 64, "2.33.0")


if __name__ == "__main__":
    unittest.main()

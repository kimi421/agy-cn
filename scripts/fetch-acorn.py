"""Download the pinned MIT-licensed parser and verify the registry checksum."""
import base64
import hashlib
import io
import json
import tarfile
import urllib.request
from pathlib import Path

VERSION = "8.18.0"
ROOT = Path(__file__).resolve().parents[1]
with urllib.request.urlopen(f"https://registry.npmjs.org/acorn/{VERSION}", timeout=20) as response:
    metadata = json.load(response)
assert metadata["version"] == VERSION and metadata["license"] == "MIT"
with urllib.request.urlopen(metadata["dist"]["tarball"], timeout=30) as response:
    archive = response.read()
integrity = "sha512-" + base64.b64encode(hashlib.sha512(archive).digest()).decode()
if integrity != metadata["dist"]["integrity"]:
    raise ValueError("Acorn archive integrity mismatch")
target = ROOT / "vendor/acorn"
with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as tar:
    for name, destination in [("dist/acorn.js", "acorn.cjs"), ("LICENSE", "LICENSE"), ("package.json", "package.json")]:
        (target / destination).write_bytes(tar.extractfile(f"package/{name}").read())
(target / "PROVENANCE.json").write_text(json.dumps({
    "name": "acorn", "version": VERSION, "license": "MIT",
    "tarball": metadata["dist"]["tarball"], "integrity": integrity,
}, indent=2) + "\n", encoding="utf-8")
print(f"Verified acorn {VERSION}: parser, license, and provenance saved.")

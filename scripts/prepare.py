"""Build local patch files from a fingerprinted Antigravity installation."""
import argparse
import hashlib
import json
import mmap
import os
import shutil
import struct
import subprocess
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def file_digest(path):
    result = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            result.update(block)
    return result.hexdigest()


def require_digest(actual, expected, name):
    if actual.lower() != expected.lower():
        raise ValueError(f"{name} fingerprint mismatch; this build is not supported")


def read_asar(archive):
    if len(archive) < 16:
        raise ValueError("Invalid ASAR header")
    size, header_size, payload_size, json_size = struct.unpack_from("<4I", archive)
    if size != 4 or header_size != payload_size + 4 or json_size > payload_size - 4:
        raise ValueError("Invalid ASAR pickle sizes")
    header = json.loads(archive[16:16 + json_size])
    return header, archive[8 + header_size:]


def asar_entry(header, name):
    entry = header
    for part in name.split("/"):
        entry = entry["files"][part]
    return entry


def read_entry(header, data, name):
    entry = asar_entry(header, name)
    if entry.get("unpacked") or "link" in entry:
        raise ValueError(f"Expected a packed file: {name}")
    start, size = int(entry["offset"]), entry["size"]
    if start < 0 or size < 0 or start + size > len(data):
        raise ValueError(f"Invalid ASAR file bounds: {name}")
    return data[start:start + size]


def replace_entry(archive, name, replacement):
    header, data = read_asar(archive)
    entry = asar_entry(header, name)
    entry["offset"], entry["size"] = str(len(data)), len(replacement)
    block_size = entry.get("integrity", {}).get("blockSize", 4194304)
    entry["integrity"] = {
        "algorithm": "SHA256", "hash": digest(replacement), "blockSize": block_size,
        "blocks": [digest(replacement[i:i + block_size]) for i in range(0, len(replacement), block_size)],
    }
    encoded = json.dumps(header, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    payload = struct.pack("<I", len(encoded)) + encoded
    payload += b"\0" * (-len(payload) % 4)
    pickle = struct.pack("<I", len(payload)) + payload
    result = struct.pack("<II", 4, len(pickle)) + pickle + data + replacement
    new_header, new_data = read_asar(result)
    if new_data[:len(data)] != data or read_entry(new_header, new_data, name) != replacement:
        raise ValueError("ASAR preservation check failed")
    return result


def extract_ui(binary_path, expected_hash):
    with Path(binary_path).open("rb") as stream, mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as binary:
        offset = 0
        while True:
            offset = binary.find(b"PK\x03\x04", offset)
            if offset < 0:
                break
            header_offset, offset = offset, offset + 4
            if header_offset + 30 > len(binary):
                continue
            fields = struct.unpack_from("<I5H3I2H", binary, header_offset)
            _, _, flags, method, _, _, crc, compressed, uncompressed, name_size, extra_size = fields
            name_offset = header_offset + 30
            if binary[name_offset:name_offset + name_size] != b"main.js" or flags & 9 or method not in (0, 8):
                continue
            start = name_offset + name_size + extra_size
            if start + compressed > len(binary) or uncompressed > 64 * 1024 * 1024:
                continue
            packed = binary[start:start + compressed]
            try:
                content = zlib.decompress(packed, -15) if method == 8 else packed
            except zlib.error:
                continue
            if len(content) == uncompressed and zlib.crc32(content) == crc and digest(content) == expected_hash:
                return content
    raise ValueError("A matching, CRC-verified embedded main.js was not found")


def build_scheme(original, source_hash, translated_hash, version):
    marker = "electron_1.protocol.registerSchemesAsPrivileged([\n"
    privilege = "        { scheme: 'agy-ui', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, codeCache: true } },\n"
    if original.count(marker) != 1 or not original.rstrip().endswith("}"):
        raise ValueError("Unsupported custom scheme module")
    hook = (ROOT / "patches/ui-hook.js").read_text(encoding="utf-8")
    hook = (hook.replace("__SOURCE_SHA__", source_hash)
            .replace("__TRANSLATED_SHA__", translated_hash)
            .replace("__APP_VERSION__", version))
    if version == "2.41.1":
        # The bundled index appends the first eight digits of the script digest.
        hook = hook.replace("https:", "http:").replace("require('https')", "require('http')")
        hook = hook.replace("rejectUnauthorized: false, ", "")
        hook = hook.replace("/main.js']", "/main.js*']")
        hook = hook.replace(r"main\.js$/", r"main\.js(?:\?v=" + source_hash[:8] + r")?$/")
    patched = original.replace(marker, marker + privilege)
    end = patched.rfind("}")
    patched = patched[:end] + hook + patched[end:]
    if patched.replace(privilege, "").replace(hook, "") != original:
        raise ValueError("Original custom scheme logic was not preserved")
    return patched.encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--install-dir", type=Path, default=Path(os.environ.get("LOCALAPPDATA", "")) / "Programs/Antigravity")
    parser.add_argument("--original-asar", type=Path, help="Use an existing unmodified backup if localization is already installed")
    parser.add_argument("--output-dir", type=Path, help="Defaults to releases/<Antigravity version>")
    args = parser.parse_args()
    supported_builds = json.loads((ROOT / "patches/supported.json").read_text(encoding="utf-8"))
    original_path = args.original_asar or args.install_dir / "resources/app.asar"
    binary_path = args.install_dir / "resources/bin/language_server.exe"
    archive = original_path.read_bytes()
    header, data = read_asar(archive)
    version = json.loads(read_entry(header, data, "package.json"))["version"]
    asar_hash = digest(archive)
    builds = [build for build in supported_builds if build["version"] == version]
    if not builds:
        versions = ", ".join(dict.fromkeys(build["version"] for build in supported_builds))
        raise ValueError(f"Unsupported Antigravity version {version}. Reviewed versions: {versions}")
    supported = next((build for build in builds if build["originalAsarSha256"] == asar_hash), None)
    if supported is None:
        raise ValueError(f"Original app.asar fingerprint mismatch for Antigravity {version}; restore an existing patch first or use a reviewed build")
    require_digest(file_digest(binary_path), supported["languageServerSha256"], "Language server")
    node = shutil.which("node")
    if not node:
        raise ValueError("Node.js 22 or later must be installed and available on PATH")
    output = (args.output_dir or ROOT / "releases" / version).resolve()
    output.mkdir(parents=True, exist_ok=True)
    source = extract_ui(binary_path, supported["sourceUiSha256"])
    source_path = output / "ui_main.original.js"
    source_path.write_bytes(source)
    scheme_bytes = read_entry(header, data, "dist/customScheme.js")
    (output / "customScheme.original.js").write_bytes(scheme_bytes)
    ui_path = output / "zh_cn_ui_main.js"
    subprocess.run([node, str(ROOT / "scripts/translate.cjs"), str(source_path), str(ui_path),
                    str(output / "translation-audit.json"), version], check=True)
    translated_hash = file_digest(ui_path)
    patched_scheme = build_scheme(scheme_bytes.decode("utf-8"), supported["sourceUiSha256"], translated_hash, version)
    scheme_path = output / "customScheme.patched.js"
    scheme_path.write_bytes(patched_scheme)
    for generated in (ui_path, scheme_path):
        subprocess.run([node, "--check", str(generated)], check=True)
    patched_asar = replace_entry(archive, "dist/customScheme.js", patched_scheme)
    (output / "app.asar").write_bytes(patched_asar)
    manifest = {**supported, "patchedAsarSha256": digest(patched_asar), "translatedUiSha256": translated_hash}
    (output / "patch-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Patch prepared in {output}. Installation files have not been modified.")


if __name__ == "__main__":
    main()

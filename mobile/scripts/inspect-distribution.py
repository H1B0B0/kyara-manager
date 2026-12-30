#!/usr/bin/env python3
"""Check Direct and Play release artifacts offline. Signature checks run separately."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile


ANDROID = "{http://schemas.android.com/apk/res/android}"
DIRECT_ONLY = {
    "android.permission.REQUEST_INSTALL_PACKAGES",
    "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
}
MACHINES = {"arm64-v8a": 183, "x86_64": 62}
PAGE = 16 * 1024
ELF64 = struct.Struct("<16sHHIQQQIHHHHHH")
PHDR = struct.Struct("<IIQQQQQQ")


def run(*args):
    """No shell interpolation, downloads or signing credentials required."""
    cmd = [str(value) for value in args]
    proc = subprocess.run(cmd, capture_output=True, timeout=180, encoding="utf-8", errors="replace")
    if proc.returncode:
        reason = (proc.stderr or proc.stdout).strip().splitlines()
        detail = reason[0][:400] if reason else "no diagnostic"
        raise ValueError(f"{Path(cmd[0]).name} {cmd[1]} failed ({proc.returncode}): {detail}")
    return proc.stdout


def sdk_tools(version):
    home = os.getenv("ANDROID_HOME") or os.getenv("ANDROID_SDK_ROOT")
    if not home and os.name == "nt" and os.getenv("LOCALAPPDATA"):
        home = Path(os.environ["LOCALAPPDATA"]) / "Android" / "Sdk"
    if not home:
        raise ValueError("Set ANDROID_HOME to the Android SDK directory")
    folder = Path(home) / "build-tools" / version
    suffix = ".exe" if os.name == "nt" else ""
    return folder / ("aapt" + suffix), folder / ("zipalign" + suffix)


def apk_manifest(apk, aapt):
    badging = run(aapt, "dump", "badging", apk)
    package = re.search(r"^package:\s*(.*)$", badging, re.MULTILINE)
    target = re.search(r"^targetSdkVersion:\s*'(\d+)'", badging, re.MULTILINE)
    if not package or not target:
        raise ValueError("aapt missing package or targetSdkVersion")
    fields = dict(re.findall(r"(\w+)='([^']*)'", package[1]))
    permissions = set()
    for line in run(aapt, "dump", "permissions", apk).splitlines():
        if line.strip().startswith("uses-permission"):
            match = re.match(
                r"\s*uses-permission(?:-sdk-(?:m|\d+))?:\s*(?:name=)?'?([\w.]+)'?(?=\s|$)", line
            )
            if not match:
                raise ValueError(f"Unrecognized aapt permission: {line}")
            permissions.add(match[1])
    return {
        "applicationId": fields.get("name"),
        "versionName": fields.get("versionName"),
        "versionCode": int(fields.get("versionCode", "-1")),
        "targetSdk": int(target[1]),
        "permissions": sorted(permissions),
        "debuggable": bool(re.search(r"^application-debuggable\b", badging, re.MULTILINE)),
    }


def bundle_manifest(bundle, java):
    # Feature modules can also declare permissions that are absent from base.
    with zipfile.ZipFile(bundle) as archive:
        modules = {name.split("/")[0] for name in archive.namelist()
                   if re.fullmatch(r"[^/]+/manifest/AndroidManifest\.xml", name)}
    if "base" not in modules:
        raise ValueError("Missing base module manifest")
    permissions = set()
    for module in sorted(modules):
        xml = run(*java, "dump", "manifest", f"--bundle={bundle}", f"--module={module}")
        manifest = ET.fromstring(xml)
        if manifest.tag != "manifest":
            raise ValueError(f"Invalid manifest for {module}")
        for child in manifest:
            if child.tag.startswith("uses-permission"):
                permissions.add(child.attrib[ANDROID + "name"])
        if module == "base":
            base = manifest
    sdk = base.find("uses-sdk")
    app = base.find("application")
    if sdk is None or app is None:
        raise ValueError("Missing uses-sdk or application in base manifest")
    return {
        "applicationId": base.get("package"),
        "versionName": base.get(ANDROID + "versionName"),
        "versionCode": int(base.get(ANDROID + "versionCode", "-1")),
        "targetSdk": int(sdk.get(ANDROID + "targetSdkVersion", "-1")),
        "permissions": sorted(permissions),
        "debuggable": app.get(ANDROID + "debuggable", "false").lower() != "false",
    }


def check_manifest(manifest, expected, direct):
    errors = []
    for key, value in expected.items():
        if manifest.get(key) != value:
            errors.append(f"{key} expected {value!r}, found {manifest.get(key)!r}")
    permissions = set(manifest["permissions"])
    if not permissions:
        errors.append("No uses-permission entries found")
    mismatch = DIRECT_ONLY - permissions if direct else DIRECT_ONLY & permissions
    for permission in sorted(mismatch):
        errors.append(("Missing " if direct else "Forbidden ") + permission)
    if manifest["debuggable"]:
        errors.append("Release build is debuggable")
    return errors


def load_alignments(stream, size, abi):
    """Inspect little-endian ELF64 program headers directly, without readelf."""
    header = ELF64.unpack(stream.read(ELF64.size))
    ident, machine, offset, stride, count = header[0], header[2], header[5], header[9], header[10]
    if ident[:7] != b"\x7fELF\x02\x01\x01" or machine != MACHINES[abi]:
        raise ValueError(f"Invalid ELF64 for {abi}")
    if offset < ELF64.size or stride != PHDR.size or offset + count * stride > size:
        raise ValueError("Invalid ELF program header table")
    stream.seek(offset)
    alignments = []
    for _ in range(count):
        kind, _, file_offset, vaddr, _, filesz, memsz, align = PHDR.unpack(stream.read(stride))
        if kind != 1:  # PT_LOAD
            continue
        if filesz > memsz or file_offset + filesz > size:
            raise ValueError("Invalid PT_LOAD segment bounds")
        if align < PAGE or align & (align - 1) or (file_offset - vaddr) % align:
            raise ValueError(f"Invalid PT_LOAD alignment {align:#x}, offset {file_offset:#x}, vaddr {vaddr:#x}")
        alignments.append(align)
    if not alignments:
        raise ValueError("Missing ELF PT_LOAD")
    return alignments


def native_libraries(path):
    loads = {}
    with zipfile.ZipFile(path) as archive:
        for entry in archive.infolist():
            match = re.search(r"(?:^|/)(arm64-v8a|x86_64)/[^/]+\.so$", entry.filename)
            if not match:
                continue
            if entry.filename in loads:
                raise ValueError(f"Duplicate native library {entry.filename}")
            try:
                with archive.open(entry) as stream:
                    loads[entry.filename] = load_alignments(stream, entry.file_size, match[1])
            except (ValueError, struct.error) as exc:
                raise ValueError(f"{entry.filename}: {exc}") from exc
    return loads


def check_extension(path, bundle, dist):
    prefix = ("base/" if bundle else "") + "assets/extension/"
    expected = {p.relative_to(dist).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                for d in ("icons", "content", "sidepanel") for p in (dist / d).rglob("*") if p.is_file()}
    manifest = (dist / "manifest.json").read_bytes()
    expected["manifest.json"] = hashlib.sha256(manifest).hexdigest()
    version = json.loads(manifest)["version"]
    if not version or not {"content/content.js", "sidepanel/index.html"}.issubset(expected):
        raise ValueError("Missing extension assets")
    with zipfile.ZipFile(path) as archive:
        files = [entry for entry in archive.infolist() if entry.filename.startswith(prefix) and not entry.is_dir()]
        actual = {entry.filename[len(prefix):]: hashlib.sha256(archive.read(entry)).hexdigest() for entry in files}
    if len(files) != len(expected) or actual != expected:
        raise ValueError("Embedded extension differs from the synchronized build")
    return {"version": version, "sha256": actual}


def inspect_artifact(args, label, path, result):
    if not path.is_file() or path.stat().st_size == 0:
        raise ValueError(f"Missing or empty file {path.name}")
    result["sizeBytes"] = path.stat().st_size
    result["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
    if label == "bundle":
        java = ("java", "-jar", args.bundletool)
        run(*java, "validate", f"--bundle={path}")
        result["bundletoolValidated"] = True
        result["manifest"] = bundle_manifest(path, java)
        config = json.loads(run(*java, "dump", "config", f"--bundle={path}"))
        native = config["optimizations"]["uncompressNativeLibraries"]
        if not isinstance(native, dict):
            raise ValueError("Invalid bundle native library configuration")
        result["pageAlignment"] = native.get("alignment")
        if native.get("enabled") is not True or result["pageAlignment"] != "PAGE_ALIGNMENT_16K":
            raise ValueError("Expected uncompressed native libraries with PAGE_ALIGNMENT_16K")
    else:
        aapt, zipalign = sdk_tools(args.build_tools_version)
        result["manifest"] = apk_manifest(path, aapt)
        run(zipalign, "-c", "-P", "16", "4", path)
        result["zipaligned16K"] = True
    result["loadAlignments"] = native_libraries(path)
    result["extension"] = check_extension(path, label == "bundle", args.extension_dist)
    direct = label == "direct"
    expected = {
        "applicationId": args.application_id,
        "versionName": args.version_name,
        "versionCode": args.version_code,
        "targetSdk": args.direct_target if direct else args.play_target,
    }
    return check_manifest(result["manifest"], expected, direct)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--direct", required=True, type=Path, help="Direct release APK")
    parser.add_argument("--play", required=True, type=Path, help="Play release APK")
    parser.add_argument("--bundle", required=True, type=Path, help="Play release AAB")
    parser.add_argument("--bundletool", required=True, type=Path, help="Path to bundletool-all.jar")
    parser.add_argument("--report", required=True, type=Path, help="Output JSON, also written on validation failure")
    parser.add_argument("--application-id", default="com.kyaramanager.mobile")
    parser.add_argument("--version-name", default="1.4.0")
    parser.add_argument("--version-code", type=int, default=19)
    parser.add_argument("--direct-target", type=int, default=35)
    parser.add_argument("--play-target", type=int, default=36)
    parser.add_argument("--build-tools-version", default="36.0.0")
    parser.add_argument("--extension-dist", type=Path, default=Path(__file__).resolve().parents[2] / "dist")
    args = parser.parse_args(argv)
    if args.report.resolve() in {p.resolve() for p in (args.direct, args.play, args.bundle, args.bundletool)}:
        parser.error("--report must be distinct from all inputs")

    report = {"artifacts": {}, "errors": []}
    for label in ("direct", "play", "bundle"):
        path = getattr(args, label)
        result = {"file": path.name}
        report["artifacts"][label] = result
        try:
            errors = inspect_artifact(args, label, path, result)
        except (OSError, ValueError, KeyError, TypeError, ET.ParseError,
                zipfile.BadZipFile, RuntimeError, subprocess.TimeoutExpired) as exc:
            errors = [str(exc)]
        result["ok"] = not errors
        for error in errors:
            report["errors"].append(f"{label}: {error}")
            print(f"{label}: {error}", file=sys.stderr)
        if not errors:
            print(f"{label}: {path.name} OK ({len(result['loadAlignments'])} 64-bit libraries)")

    report["ok"] = not report["errors"]
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())

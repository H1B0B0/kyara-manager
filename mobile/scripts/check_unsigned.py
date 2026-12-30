"""Prove the production verifier rejects all three inspected, unsigned Gradle outputs."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import zipfile


ROLES = ("direct", "play", "bundle")
VERIFIER = Path(__file__).with_name("VerifyDistribution.java")
APK_SIGNER = Path("build-tools/36.0.0/lib/apksigner.jar")


def inspected_bytes(paths, inspection):
    """An unrelated, malformed or already signed input must not count as a rejection."""
    if inspection["ok"] is not True:
        raise ValueError("The Android content inspection did not pass")
    hashes = {}
    for role, path in zip(ROLES, paths):
        checked = inspection["artifacts"][role]
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if checked["ok"] is not True or checked["file"] != path.name or checked["sha256"] != digest:
            raise ValueError(f"{role} no longer matches the inspected release artifact")
        with zipfile.ZipFile(path) as archive:
            if any(re.fullmatch(r"META-INF/[^/]+\.(SF|RSA|DSA|EC)", name, re.I) for name in archive.namelist()):
                raise ValueError(f"{role} contains JAR signature metadata")
            if role != "bundle":
                # APK Signature Scheme v2/v3 appends its block immediately before the central directory.
                with path.open("rb") as stream:
                    stream.seek(archive.start_dir - 16)
                    if stream.read(16) == b"APK Sig Block 42":
                        raise ValueError(f"{role} contains an APK signing block")
        hashes[role] = digest
    if len(set(hashes.values())) != len(ROLES):
        raise ValueError("Expected three different release artifacts")
    return hashes


def check_unsigned(paths, inspection):
    hashes = inspected_bytes(paths, inspection)
    # Pass only the runtime paths and two intentionally unrelated public fingerprints.
    env = {key: os.environ[key] for key in ("PATH", "JAVA_HOME", "SystemRoot", "TEMP", "TMP", "WINDIR")
           if key in os.environ}
    env["ANDROID_DISTRIBUTION_CERT_SHA256"] = "a" * 64
    env["ANDROID_PLAY_UPLOAD_CERT_SHA256"] = "b" * 64
    verifier = ["java", "-cp", Path(os.environ["ANDROID_HOME"]) / APK_SIGNER, VERIFIER]
    result = subprocess.run([*verifier, *paths], capture_output=True, text=True, timeout=180, env=env)
    # A missing tool, compile error, wrong pin or rejection of only the first APK must fail the test.
    if (result.returncode != 1 or result.stdout.strip() or
            result.stderr.splitlines() != [f"UNSIGNED {role}" for role in ROLES]):
        raise RuntimeError(f"Unexpected production verification result ({result.returncode}): "
                           f"{result.stdout[-500:]} {result.stderr[-1000:]}")
    if inspected_bytes(paths, inspection) != hashes:
        raise ValueError("Release artifacts changed during verification")
    return {"ok": True, "unsignedRejected": list(ROLES), "sha256": hashes}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in (*ROLES, "inspection", "report"):
        parser.add_argument("--" + name, type=Path, required=True)
    args = parser.parse_args()
    paths = [getattr(args, role) for role in ROLES]
    if args.report.resolve() in {path.resolve() for path in (*paths, args.inspection)}:
        parser.error("--report must not overwrite an inspected input")
    report = check_unsigned(paths, json.loads(args.inspection.read_text(encoding="utf-8")))
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print("Production verifier rejected unsigned Direct APK, Play APK and Play AAB")


if __name__ == "__main__":
    main()

"""Check the exact mobile release tag, version and source before reading signing material."""
import os
from pathlib import Path
import re
import subprocess


DIRECT_CERTIFICATE = "f3480f0241618d3102ce9913f2d4404c3a81851fb7b78e70cb946994c435538a"


def source_version(text):
    versions = re.findall(r'(?m)^\s*versionName\s*=\s*"(\d+\.\d+\.\d+)"\s*$', text)
    codes = re.findall(r'(?m)^\s*versionCode\s*=\s*(\d+)\s*$', text)
    if len(versions) != 1 or len(codes) != 1:
        raise ValueError("Both distribution variants must inherit the same version and code")
    return versions[0], int(codes[0])


def validate(version, code, ref, commit, main, previous, pins):
    if ref != "refs/tags/mobile-v" + version or not commit or commit != main:
        raise ValueError("A matching mobile-vX.Y.Z tag on main is required")
    if any(tuple(map(int, version.split("."))) <= tuple(map(int, old.split("."))) or code <= old_code
           for old, old_code in previous):
        raise ValueError("Both version and Android code must increase")
    for name in ("ANDROID_DISTRIBUTION_CERT_SHA256", "ANDROID_PLAY_UPLOAD_CERT_SHA256"):
        if not re.fullmatch(r"[a-fA-F0-9]{64}", pins.get(name, "").strip().replace(":", "")):
            raise ValueError("Missing or invalid " + name)
    if pins["ANDROID_DISTRIBUTION_CERT_SHA256"].strip().replace(":", "").lower() != DIRECT_CERTIFICATE:
        raise ValueError("Direct certificate differs from the signed mobile-v1.3.4 APK")


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


if __name__ == "__main__":
    if git("rev-parse", "--is-shallow-repository") != "false":
        raise ValueError("A full checkout is required")
    path = "mobile/app/build.gradle.kts"
    version, code = source_version(Path(path).read_text(encoding="utf-8"))
    previous = [("1.3.5", 18)]  # reserved for the separate, unpublished SDK 36 candidate
    for tag in git("tag", "--list", "mobile-v*").splitlines():
        if re.fullmatch(r"mobile-v\d+\.\d+\.\d+", tag) and tag != "mobile-v" + version:
            old_source = git("show", f"{tag}:{path}")
            previous.append((tag.removeprefix("mobile-v"), source_version(old_source)[1]))
    validate(version, code, os.environ["GITHUB_REF"], git("rev-parse", "HEAD"),
             git("rev-parse", "origin/main"), previous, os.environ)
    if git("rev-parse", f"mobile-v{version}^{{commit}}") != git("rev-parse", "HEAD") or \
            git("rev-parse", os.environ["GITHUB_SHA"] + "^{commit}") != git("rev-parse", "HEAD"):
        raise ValueError("Unexpected tag commit")
    with open(os.environ["GITHUB_OUTPUT"], "a") as out:
        print(f"version={version}\ncode={code}", file=out)

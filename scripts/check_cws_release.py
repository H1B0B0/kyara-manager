"""Read-only preflight for a tag-triggered Chrome Web Store release."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import zipfile


ROOT = Path(__file__).resolve().parents[1]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify_package(package, lock, manifest, archive):
    version = package.get("version")
    require(isinstance(version, str) and re.fullmatch(r"(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}", version),
            "Expected a stable three-component extension version")
    require(0 < max(map(int, version.split("."))) <= 65535, "Invalid Chrome version component")
    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        names = [name for name in bundle.namelist() if not name.endswith("/")]
        require(len(names) == len(set(names)) and "manifest.json" in names, "Missing manifest or duplicate ZIP entries")
        require(bundle.testzip() is None, "Damaged extension package")
        packaged = json.loads(bundle.read("manifest.json"))
        worker = packaged.get("background", {}).get("service_worker")
        require(worker and worker in names, "Missing packaged service worker")
    require(manifest.get("manifest_version") == packaged.get("manifest_version") == 3, "Expected Manifest V3")
    require(version == manifest.get("version") == packaged.get("version") ==
            lock.get("version") == lock.get("packages", {}).get("", {}).get("version"),
            "Versions differ between package, lockfile, source manifest and ZIP")
    return version


def verify_release(env, event, version, commit):
    tag = "refs/tags/v" + version
    require(env.get("GITHUB_ACTIONS") == "true" and env.get("GITHUB_EVENT_NAME") == "push",
            "Only a GitHub Actions push can publish")
    require(env.get("GITHUB_REPOSITORY", "").lower() == "h1b0b0/kyara-manager", "Unexpected repository")
    require(event.get("created") is True and event.get("deleted") is False and event.get("forced") is False,
            "The push must create a new tag")
    require(env.get("GITHUB_REF") == event.get("ref") == tag, "Tag does not match the extension version")
    # Peel annotated tags as well as lightweight tags, including the push payload.
    sha, after = env.get("GITHUB_SHA", ""), event.get("after", "")
    require(all(re.fullmatch(r"[0-9a-f]{40}", value) for value in (sha, after)), "Missing or invalid event SHA")
    head = commit("HEAD")
    require(head and all(commit(ref) == head for ref in (tag, sha, after, "refs/remotes/origin/main")),
            "Tag, event, checkout and main must point to the same commit")


def check_history(version):
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()

    require(git("rev-parse", "--is-shallow-repository") == "false", "A full checkout is required")
    current = tuple(map(int, version.split(".")))
    for tag in git("tag", "--list", "v*").splitlines():
        if tag != "v" + version and re.fullmatch(r"v\d+\.\d+\.\d+", tag):
            require(current > tuple(map(int, tag[1:].split("."))), "Extension version must increase")


def resolve_commit(ref):
    return subprocess.check_output(
        ["git", "rev-parse", "--verify", ref + "^{commit}"], cwd=ROOT, text=True
    ).strip()


def package_digest(archive, expected=None):
    digest = hashlib.sha256(archive).hexdigest()
    require(expected is None or expected == digest, "Downloaded ZIP differs from the verified artifact")
    return digest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expected-sha256", required=True)
    args = parser.parse_args()
    archive = (ROOT / "dist/kyara-manager-cws.zip").read_bytes()
    package, lock, manifest = (json.loads((ROOT / name).read_bytes())
                               for name in ("package.json", "package-lock.json", "manifest.json"))
    version = verify_package(package, lock, manifest, archive)
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_bytes())
    verify_release(os.environ, event, version, resolve_commit)
    check_history(version)
    print("sha256=" + package_digest(archive, args.expected_sha256))


if __name__ == "__main__":
    main()

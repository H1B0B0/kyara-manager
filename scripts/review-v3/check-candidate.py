"""Exercise the real extension ZIP and release text paths in a credential-free archive."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

root = Path(__file__).resolve().parents[2]
results = root / "review-results"
plan = json.loads((results / "plan.json").read_text())
package = root / "dist/kyara-manager-cws.zip"
digest = hashlib.sha256(package.read_bytes()).hexdigest()
report = {"sha": plan["sha"], "zip": digest, "rejected": [], "notes": {}}

# No store credentials. The process cannot reach OAuth, even if a guard regresses.
env = {k: v for k, v in os.environ.items() if not k.startswith(("CHROME_", "CWS_", "GITHUB_", "GH_"))}
env.update(GITHUB_ACTIONS="true", GITHUB_EVENT_NAME="push", GITHUB_REPOSITORY="H1B0B0/kyara-manager",
           GITHUB_REF="refs/tags/v" + plan["extension"], CWS_VERIFIED_SHA256=digest)


def check_stop(case, expected, path=package, **values):
    cp = subprocess.run(["node", "--import=data:text/javascript,delete%20globalThis.fetch",
                         root / "scripts/publish-cws.mjs", path], text=True, capture_output=True,
                        env={**env, **values}, encoding="utf-8", timeout=15)
    if cp.returncode != 1 or expected not in cp.stderr:
        raise RuntimeError(f"Unexpected publisher outcome for {case}: {cp.stderr[-300:]}")
    print("Publisher check passed", case)
    if case != "intact ZIP":
        report["rejected"].append(case)


# The intact ZIP reaches the missing-credentials stop without any publisher key.
# All negative cases must stop earlier, even for an otherwise valid ZIP.
check_stop("intact ZIP", "Variables CWS manquantes")
check_stop("different extension ID", "Identifiant Chrome Web Store différent",
           CHROME_EXTENSION_ID="a" * 32, CHROME_CLIENT_ID="fixture",
           CHROME_CLIENT_SECRET="fixture", CHROME_REFRESH_TOKEN="fixture")
report["unsignedZipIntegrityPassed"] = True
check_stop("missing digest", "Empreinte SHA-256", CWS_VERIFIED_SHA256="")
check_stop("different digest", "ne correspond pas", CWS_VERIFIED_SHA256="0" * 64)
check_stop("manual event", "Publication réservée", GITHUB_EVENT_NAME="workflow_dispatch")
with tempfile.TemporaryDirectory() as folder:
    modified = Path(folder) / package.name
    modified.write_bytes(package.read_bytes())
    with zipfile.ZipFile(modified, "a") as archive:
        archive.comment = b"changed after verification"
    check_stop("modified ZIP", "ne correspond pas", modified)

for channel in ("extension", "desktop", "android"):
    with tempfile.TemporaryDirectory() as folder:
        paths = [Path(folder) / name for name in ("latest-notes.md", "version-notes.md")]
        for path in paths:
            path.write_bytes(b"Download links\n")
        cmd = [sys.executable, "-B", root / "scripts/release_notes.py", channel, plan[channel]]
        body = subprocess.check_output(cmd)
        subprocess.run([*cmd, *paths], check=True)
        for path in paths:
            if path.read_text(encoding="utf-8") != body.decode("utf-8") + "\nDownload links\n":
                raise ValueError("Missing version notes or download links")
        if channel == "android" and not all(s.startswith(b"- ") for s in body.splitlines()[:4]):
            raise ValueError("Android preview must start with the actual changes")
        report["notes"][channel] = hashlib.sha256(body).hexdigest()
        print("Release notes", channel, plan[channel], "FR EN ES")
(results / "candidate.json").write_text(json.dumps(report, indent=2) + "\n")

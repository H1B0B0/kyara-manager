"""Exercise the real extension ZIP and release text paths in a credential-free archive."""
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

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


def refused(script, expected, **values):
    cp = subprocess.run(["node", "--import=data:text/javascript,delete%20globalThis.fetch",
                         root / "scripts" / script, package], text=True, capture_output=True,
                        env={**env, **values}, encoding="utf-8", timeout=15)
    if not cp.returncode or expected not in cp.stderr:
        raise RuntimeError(f"{script} did not reject for {expected}")
    report["rejected"].append([script, expected])
    print("Blocked", script, expected)


for entry in ("verify-cws-signature.mjs", "publish-cws.mjs"):
    refused(entry, "Missing or invalid CWS_ZIP_SIGNATURE_BASE64")
    refused(entry, "Unexpected CWS signer", CWS_ZIP_SIGNATURE_BASE64=base64.b64encode(bytes(64)).decode(),
            CWS_SIGNER_SHA256="0" * 64, CWS_SIGNER_SPKI_BASE64="aW52YWxpZA==")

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

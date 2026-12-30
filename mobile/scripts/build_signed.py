"""Build Android release packages. Publication always requires the separate byte-level gate."""
import base64
import os
from pathlib import Path
import re
import subprocess
import tempfile

MOBILE = Path(__file__).resolve().parents[1]
FIELDS = ("KEYSTORE_BASE64", "KEYSTORE_PASSWORD", "KEY_ALIAS", "KEY_PASSWORD")


def pin(env, name):
    value = env.get(name, "").strip().replace(":", "").lower()
    if not re.fullmatch("[0-9a-f]{64}", value):
        raise ValueError(f"Missing or invalid {name}")
    return value


def plan(env):
    direct = pin(env, "ANDROID_DISTRIBUTION_CERT_SHA256")
    upload = pin(env, "ANDROID_PLAY_UPLOAD_CERT_SHA256")
    tasks = {"ANDROID_": [":app:assembleDirectRelease"]}
    # Share a key only when BOTH pins explicitly identify the same certificate.
    prefix = "ANDROID_" if direct == upload else "ANDROID_PLAY_UPLOAD_"
    tasks.setdefault(prefix, []).extend([":app:assemblePlayRelease", ":app:bundlePlayRelease"])
    for prefix in tasks:
        for field in FIELDS:
            if not env.get(prefix + field):
                raise ValueError("Missing " + prefix + field)
    return tasks


def build(env):
    # No key path inherited from the machine. Each Gradle process receives only
    # the material for the certificate selected by this batch's explicit pin.
    clean = {k: v for k, v in env.items() if not k.startswith(("ANDROID_KEY", "ANDROID_PLAY_UPLOAD_"))}
    command = MOBILE / ("gradlew.bat" if os.name == "nt" else "gradlew")
    for prefix, tasks in plan(env).items():
        with tempfile.TemporaryDirectory(prefix="km-sign-") as temp:
            path = Path(temp) / "signer.keystore"
            encoded = "".join(env[prefix + "KEYSTORE_BASE64"].split())
            path.write_bytes(base64.b64decode(encoded, validate=True))
            if not path.stat().st_size:
                raise ValueError("Empty signing material")
            child = {**clean, "ANDROID_KEYSTORE_PATH": str(path),
                     **{"ANDROID_" + field: env[prefix + field] for field in FIELDS[1:]}}
            subprocess.run([command, "--no-daemon", "--max-workers=2", *tasks],
                           cwd=MOBILE, env=child, check=True)


if __name__ == "__main__":
    build(os.environ)

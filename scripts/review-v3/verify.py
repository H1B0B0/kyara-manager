"""Inspect local build products. Only review-results goes to Actions."""
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
import zipfile

reports = Path("review-results")
plan = json.loads((reports / "plan.json").read_text())
target = sys.argv[1]
dist = Path("dist")
result = {"sha": plan["sha"], "platform": platform.system(), "target": target, "sha256": {}}


def check(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def record(path):
    result["sha256"][path.as_posix()] = digest(path.read_bytes())


def execute(*command, cwd=None):
    return subprocess.check_output(command, cwd=cwd, text=True, stderr=subprocess.STDOUT).strip()


files = {p.relative_to(dist).as_posix(): digest(p.read_bytes())
         for name in ("icons", "content", "sidepanel") for p in (dist / name).rglob("*") if p.is_file()}
files["manifest.json"] = digest((dist / "manifest.json").read_bytes())
manifest = json.loads((dist / "manifest.json").read_text(encoding="utf-8"))
check(manifest["version"] == plan["extension"] and manifest["manifest_version"] == 3, "Wrong extension")
check("content/content.js" in files and "sidepanel/index.html" in files, "Missing shared UI")
result["shared"] = files


def verify_zip(archive, prefix, expected):
    names = [e.filename for e in archive.infolist() if not e.is_dir() and e.filename.startswith(prefix)]
    check(len(names) == len(expected), "Unexpected archive entries")
    check({n[len(prefix):]: digest(archive.read(n)) for n in names} == expected, "Extension files differ")


if target == "extension":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from check_cws_release import verify_package
    package = dist / "kyara-manager-cws.zip"
    record(package)
    version = verify_package(*(json.loads(Path(file).read_bytes()) for file in
                              ("package.json", "package-lock.json", "manifest.json")), package.read_bytes())
    check(version == plan["extension"], "Wrong CWS version")
    expected = dict(files)
    for name in ("LICENSE", "background/service-worker.js"):
        expected[name] = digest((dist / name).read_bytes())
    with zipfile.ZipFile(package) as archive:
        verify_zip(archive, "", expected)
    result["signature"] = "Review ZIP only. No Web Store signature."
elif target == "android":
    sdk = Path(os.environ["ANDROID_HOME"]) / "build-tools" / "36.0.0"
    for channel in ("direct", "play"):
        folder = Path("mobile/app/build/outputs/apk") / channel / "debug"
        apk, = folder.glob("*.apk")
        record(apk)
        meta = json.loads((folder / "output-metadata.json").read_text())
        output, = meta["elements"]
        check(output["versionCode"] == plan["code"] and output["versionName"] == plan["android"] + "-debug",
              "Wrong Android build metadata")
        check(meta["applicationId"] == "com.kyaramanager.mobile.debug", "Unexpected app ID")
        aapt = sdk / ("aapt.exe" if os.name == "nt" else "aapt")
        data = execute(aapt, "dump", "badging", apk)
        for key in ("versionName", "versionCode"):
            check(f"{key}='{output[key]}'" in data.splitlines()[0], "Wrong Android manifest")
        for permission in ("REQUEST_INSTALL_PACKAGES", "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"):
            check(("android.permission." + permission in data) == (channel == "direct"), permission)
        target_sdk = 35 if channel == "direct" else 36
        check(f"targetSdkVersion:'{target_sdk}'" in data, "Wrong target SDK")
        with zipfile.ZipFile(apk) as archive:
            verify_zip(archive, "assets/extension/", files)
            check(not any(n.upper().startswith("META-INF/") and n.upper().endswith((".RSA", ".DSA", ".EC", ".SF"))
                          for n in archive.namelist()), "Unexpected JAR signature")
            with apk.open("rb") as stream:
                stream.seek(archive.start_dir - 16)
                check(stream.read(16) != b"APK Sig Block 42", "Unexpected APK signing block")
        result[channel] = [line for line in data.splitlines()
                           if line.startswith(("package:", "targetSdkVersion:", "sdkVersion:"))]
    result["signature"] = "Unsigned debug APKs. No upgrade or publisher signature tested."
elif target == "desktop":
    directory = Path("desktop/release")
    for package in directory.iterdir():
        if package.is_file() and package.suffix in {".exe", ".zip", ".dmg", ".blockmap", ".yml"}:
            record(package)
    asars = list(directory.rglob("app.asar"))
    check(len(asars) == (2 if sys.platform == "darwin" else 1), "Missing packaged architecture")
    for asar in asars:
        record(asar)
        embedded = asar.parent / "extension"
        check({p.relative_to(embedded).as_posix(): digest(p.read_bytes())
               for p in embedded.rglob("*") if p.is_file()} == files, "Embedded desktop files differ")
        version = execute("node", "-e", "console.log(JSON.parse(require('@electron/asar').extractFile("
                          "process.argv[1], 'package.json')).version)", asar.resolve(), cwd="desktop")
        check(version == plan["desktop"], "Wrong version in app.asar")
    result["desktop"] = plan["desktop"]
    if sys.platform == "darwin":
        apps = list(directory.glob("mac*/*.app"))
        check(len(apps) == 2, "Expected two macOS bundles")
        for app in apps:
            execute("codesign", "--verify", "--deep", "--strict", app)
            info = execute("codesign", "-dv", "--verbose=4", app)
            check("Signature=adhoc" in info, "Expected only an ad hoc signature")
        result["signature"] = "macOS ad hoc integrity only. No Developer ID or notarization."
    elif os.name == "nt":
        binary = directory / "win-unpacked/Kyara Manager Desktop.exe"
        record(binary)
        status = execute("powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
                         "(Get-AuthenticodeSignature -LiteralPath 'desktop/release/win-unpacked/Kyara Manager Desktop.exe').Status")
        check(status == "NotSigned", "Unexpected Authenticode status " + status)
        result["signature"] = "NotSigned"
    else:
        raise ValueError("Desktop review expects the macOS or Windows job")
else:
    raise ValueError("Unknown job")

(reports / (target + ".json")).write_text(json.dumps(result, indent=2) + "\n")
print(result["signature"], result["sha256"])

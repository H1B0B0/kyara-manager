"""Exercise the distribution gate on isolated, disposable, synthetic signatures only."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
SDK = Path(os.environ["ANDROID_HOME"])
TOOLS = SDK / "build-tools/36.0.0"
APK_SIGNER = TOOLS / "lib/apksigner.jar"
DIRECT_PIN = "ANDROID_DISTRIBUTION_CERT_SHA256"
UPLOAD_PIN = "ANDROID_PLAY_UPLOAD_CERT_SHA256"
ENV = {key: value for key, value in os.environ.items()
       if key not in (DIRECT_PIN, UPLOAD_PIN) and not key.startswith(("ANDROID_KEY", "ANDROID_PLAY_UPLOAD_"))}
ENV["FIXTURE_PASS"] = secrets.token_hex(24)


def run(*args, expected_error=None, env=ENV):
    cp = subprocess.run(args, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=180)
    if expected_error is not None and cp.returncode and expected_error.encode() in cp.stdout:
        return
    if expected_error is not None or cp.returncode:
        raise RuntimeError(f"Unexpected result from {args[0]} ({cp.returncode})\n"
                           + cp.stdout.decode(errors="replace")[-1200:])
    return cp.stdout


def cert(folder, label, name):
    key = folder / (label + ".p12")
    base = ["-keystore", key, "-alias", "review", "-storepass:env", "FIXTURE_PASS", "-storetype", "PKCS12"]
    run("keytool", "-genkeypair", *base, "-keyalg", "RSA", "-keysize", "2048",
        "-dname", "CN=" + name, "-validity", "2", "-noprompt")
    return key, hashlib.sha256(run("keytool", "-exportcert", *base)).hexdigest()


def sign_apk(key, source, target):
    run("java", "-jar", APK_SIGNER, "sign", "--ks", key, "--ks-pass", "env:FIXTURE_PASS",
        "--ks-key-alias", "review", "--out", target, source)
    run("java", "-jar", APK_SIGNER, "verify", "--verbose", target)


def exercise(args, folder):
    direct, play, aab = [folder / name for name in ("direct.apk", "play.apk", "play.aab")]
    run("javac", "-cp", APK_SIGNER, "-d", folder, HERE / "VerifyDistribution.java")
    verifier = ["java", "-cp", os.pathsep.join(map(str, (folder, APK_SIGNER))), "VerifyDistribution"]
    key, pin = cert(folder, "direct", "Synthetic Direct")
    upload, upload_pin = cert(folder, "upload", "Synthetic Upload")
    debug, debug_pin = cert(folder, "debug", "Android Debug")
    trusted = {**ENV, DIRECT_PIN: pin, UPLOAD_PIN: upload_pin}
    passed = []

    def case(name, reason=None, apk=direct, inspection=play, bundle=aab, env=trusted):
        run(*verifier, apk, inspection, bundle, env=env, expected_error=reason)
        passed.append(name)
        print("PASS", name)

    case("missing pins rejected", "Missing or invalid", env=ENV)
    case("missing upload pin rejected", "Missing or invalid", env={**ENV, DIRECT_PIN: pin})
    case("unsigned Direct rejected", "Expected one verified APK signer", apk=args.direct)
    sign_apk(key, args.direct, direct)
    sign_apk(upload, args.play, play)
    run("jarsigner", "-keystore", upload, "-storepass:env", "FIXTURE_PASS",
        "-signedjar", aab, args.bundle, "review")
    case("matching independent synthetic signers")
    # Exercise the exact source-file launcher used by the release workflow too.
    run("java", "-cp", APK_SIGNER, HERE / "VerifyDistribution.java", direct, play, aab, env=trusted)
    passed.append("release command validates signed fixtures")
    print("PASS", passed[-1])
    case("incorrect direct pin rejected", "Certificate mismatch", env={**trusted, DIRECT_PIN: upload_pin})
    case("incorrect upload pin rejected", "Certificate mismatch", env={**trusted, UPLOAD_PIN: pin})
    case("unsigned Play APK rejected", "Expected one verified APK signer", inspection=args.play)
    case("unsigned bundle rejected", "Unsigned or multisigned bundle entry", bundle=args.bundle)
    other = folder / "wrong.aab"
    run("jarsigner", "-keystore", key, "-storepass:env", "FIXTURE_PASS",
        "-signedjar", other, args.bundle, "review")
    case("wrong AAB signer rejected", "Certificate mismatch", bundle=other)
    debug_apk = folder / "debug.apk"
    sign_apk(debug, args.direct, debug_apk)
    case("debug signer rejected even if pinned", "Android Debug", apk=debug_apk, env={**trusted, DIRECT_PIN: debug_pin})
    # This is a minimal, synthetic predecessor with the same app ID, not a public binary.
    old_xml = folder / "AndroidManifest.xml"
    old_xml.write_text('<manifest xmlns:android="http://schemas.android.com/apk/res/android" '
                       'package="com.kyaramanager.mobile" android:versionCode="17" android:versionName="1.3.4">'
                       '<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>'
                       '<application android:hasCode="false"/></manifest>', encoding="utf-8")
    old_apk = folder / "synthetic-17.apk"
    old_unsigned = folder / "old-unsigned.apk"
    run(TOOLS / ("aapt2.exe" if os.name == "nt" else "aapt2"), "link", "-I",
        SDK / "platforms/android-36/android.jar", "--manifest", old_xml, "-o", old_unsigned)
    sign_apk(key, old_unsigned, old_apk)
    case("same synthetic Direct certificate at code 17 and code 19", apk=old_apk)
    run(sys.executable, HERE / "inspect-distribution.py", "--direct", direct, "--play", play,
        "--bundle", aab, "--bundletool", args.bundletool, "--report", args.report.with_name("signed-inspection.json"))
    with zipfile.ZipFile(aab, "a") as archive:
        archive.writestr("base/assets/unsigned-extra.txt", "fixture")
    case("unsigned entry added to signed bundle rejected", "Unsigned or multisigned bundle entry")
    if args.gradle:
        # CI only, inside an archive created by prepare.mjs. Gradle rewrites the AAB.
        if not (HERE.parents[1] / "review-results/plan.json").is_file():
            raise RuntimeError("Gradle rehearsal requires an isolated review archive")
        synth = dict(trusted)
        for prefix, store in (("ANDROID_", key), ("ANDROID_PLAY_UPLOAD_", upload)):
            synth[prefix + "KEYSTORE_BASE64"] = base64.b64encode(store.read_bytes()).decode("ascii")
            synth[prefix + "KEYSTORE_PASSWORD"] = synth[prefix + "KEY_PASSWORD"] = ENV["FIXTURE_PASS"]
            synth[prefix + "KEY_ALIAS"] = "review"
        subprocess.run([sys.executable, "-B", HERE / "build_signed.py"], env=synth, check=True)
        built = [f.with_name(f.name.replace("-unsigned.apk", ".apk")) for f in (args.direct, args.play)]
        run("java", "-cp", APK_SIGNER, HERE / "VerifyDistribution.java", *built, args.bundle, env=trusted)
        run(sys.executable, HERE / "inspect-distribution.py", "--direct", built[0], "--play", built[1],
            "--bundle", args.bundle, "--bundletool", args.bundletool,
            "--report", args.report.with_name("gradle-signed-inspection.json"))
        passed.append("Gradle release entry point, distinct synthetic Direct and Play signers")
        print("PASS", passed[-1])
    return passed


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--gradle", action="store_true", help="Also test release signing inside the CI archive")
    for arg in ("direct", "play", "bundle", "bundletool", "report"):
        parser.add_argument("--" + arg, required=True, type=Path)
    options = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="kyara-synthetic-") as directory:
        checks = exercise(options, Path(directory))
    options.report.write_text(json.dumps({"syntheticOnly": True, "checks": checks}, indent=2) + "\n")

"""Offline distribution checks using synthetic archives and SDK tool output."""

import contextlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile


spec = importlib.util.spec_from_file_location("distribution", Path(__file__).with_name("inspect-distribution.py"))
dist = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dist)


def elf(machine, alignments=(16384, 65536), vaddr=0):
    header = dist.ELF64.pack(
        b"\x7fELF\x02\x01\x01", 3, machine, 1, 0, 64, 0, 0, 64, 56, len(alignments), 0, 0, 0
    )
    return header + b"".join(
        dist.PHDR.pack(1, 5, 0, vaddr, 0, 64, 64, alignment) for alignment in alignments
    )


class DistributionTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / "build with spaces"
        self.root.mkdir()
        self.report = self.root / "reports" / "result.json"
        self.direct = self.root / "direct.apk"
        self.play = self.root / "play.apk"
        self.bundle = self.root / "play.aab"
        self.jar = self.root / "bundletool.jar"
        dist = self.root / "dist"
        shared = {"manifest.json": b'{"version":"2.9.0"}', "sidepanel/index.html": b"panel", "content/content.js": b"js"}
        for name, data in shared.items():
            (dist / name).parent.mkdir(exist_ok=True, parents=True)
            (dist / name).write_bytes(data)
        self.args = [
            "--direct", str(self.direct), "--play", str(self.play),
            "--bundle", str(self.bundle), "--bundletool", str(self.jar),
            "--report", str(self.report), "--extension-dist", str(dist),
        ]
        for path in (self.direct, self.play, self.bundle):
            with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
                prefix = "base/" if path == self.bundle else ""
                for name, data in shared.items():
                    archive.writestr(prefix + "assets/extension/" + name, data)
                if prefix:
                    archive.writestr("base/manifest/AndroidManifest.xml", b"fixture")
                archive.writestr(prefix + "lib/arm64-v8a/libexample.so", elf(183))
                archive.writestr(prefix + "lib/x86_64/libexample.so", elf(62))
                archive.writestr(prefix + "lib/armeabi-v7a/libignored.so", b"32-bit")
        self.config = {"optimizations": {"uncompressNativeLibraries": {
            "enabled": True, "alignment": "PAGE_ALIGNMENT_16K"
        }}}
        self.base = """<manifest xmlns:android="http://schemas.android.com/apk/res/android"
            package="com.kyaramanager.mobile" android:versionCode="19" android:versionName="1.4.0">
            <uses-sdk android:targetSdkVersion="36" />
            <uses-permission android:name="android.permission.INTERNET" />
            <application />
        </manifest>"""
        self.direct_permissions = {
            "android.permission.REQUEST_INSTALL_PACKAGES",
            "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
        }
        self.play_permissions = set()
        self.calls = []
        self.failure = None

    def fake_run(self, *args):
        tool = Path(args[0]).stem
        cmd = tuple(str(arg) for arg in args[1:])
        self.calls.append((tool, *cmd))
        if tool == "aapt":
            direct = cmd[-1] == str(self.direct)
            if cmd[:2] == ("dump", "badging"):
                return ("package: name='com.kyaramanager.mobile' versionCode='19' versionName='1.4.0'\n"
                        f"targetSdkVersion:'{35 if direct else 36}'\n")
            if cmd[:2] == ("dump", "permissions"):
                permissions = self.direct_permissions if direct else self.play_permissions
                return "\n".join(f"uses-permission: name='{p}'" for p in permissions | {"android.permission.INTERNET"})
        elif tool == "zipalign":
            self.assertEqual(cmd[:-1], ("-c", "-P", "16", "4"))
            if self.failure == "zipalign":
                raise ValueError("zipalign failed")
            return ""
        elif tool == "java":
            self.assertEqual(cmd[:2], ("-jar", str(self.jar)))
            self.assertIn(f"--bundle={self.bundle}", cmd)
            if cmd[2] == "validate":
                if self.failure == "validate":
                    raise ValueError("validate failed")
                return ""
            if cmd[2:4] == ("dump", "manifest"):
                if cmd[-1] == "--module=feature":
                    return """<manifest xmlns:android="http://schemas.android.com/apk/res/android">
                        <uses-permission-sdk-23 android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
                    </manifest>"""
                self.assertEqual(cmd[-1], "--module=base")
                return self.base
            if cmd[2:4] == ("dump", "config"):
                return json.dumps(self.config)
        self.fail(f"Unexpected command {args}")

    def inspect(self, expected, *options):
        with patch.dict("os.environ", {"ANDROID_HOME": str(self.root)}), \
             patch.object(dist, "run", self.fake_run), \
             contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            code = dist.main(self.args + list(options))
        report = json.loads(self.report.read_text(encoding="utf-8"))
        self.assertEqual(code, 0 if expected else 1, report)
        self.assertEqual(report["ok"], expected, report)
        self.assertEqual(bool(report["errors"]), not expected)
        return report

    def test_rejects_stale_embedded_extension_on_all_channels(self):
        (self.root / "dist/manifest.json").write_text('{"version":"2.9.1"}')
        errors = self.inspect(False)["errors"]
        self.assertEqual(len(errors), 3)
        self.assertTrue(all("Embedded extension differs" in e for e in errors))

    def test_complete_release_checks_both_apks_and_the_bundle(self):
        report = self.inspect(True)
        self.assertEqual(2, sum(cmd[0] == "zipalign" for cmd in self.calls))
        self.assertIn(("java", "-jar", str(self.jar), "validate", f"--bundle={self.bundle}"), self.calls)
        for label in ("direct", "play", "bundle"):
            artifact = report["artifacts"][label]
            self.assertEqual(2, len(artifact["loadAlignments"]))
            self.assertEqual(35 if label == "direct" else 36, artifact["manifest"]["targetSdk"])

    def test_cli_overrides_are_enforced_across_artifacts(self):
        report = self.inspect(False, "--version-code", "20", "--version-name", "1.4.1",
                              "--application-id", "other.id", "--direct-target", "34", "--play-target", "37")
        for label in ("direct", "play", "bundle"):
            for key in ("versionCode", "versionName", "applicationId", "targetSdk"):
                self.assertTrue(any(error.startswith(f"{label}: {key} ") for error in report["errors"]))

    def test_refuses_missing_direct_and_forbidden_play_permissions_including_features(self):
        self.play_permissions.add(self.direct_permissions.pop())
        with zipfile.ZipFile(self.bundle, "a") as archive:
            archive.writestr("feature/manifest/AndroidManifest.xml", b"fixture")
        report = self.inspect(False)
        self.assertEqual(3, len(report["errors"]))
        self.assertTrue(all(not item["ok"] for item in report["artifacts"].values()))

    def test_config_looks_at_actual_native_alignment_and_release_flag(self):
        self.config["optimizations"]["uncompressNativeLibraries"]["alignment"] = "PAGE_ALIGNMENT_4K"
        self.config["unrelated"] = "PAGE_ALIGNMENT_16K"
        self.assertIn("PAGE_ALIGNMENT_16K", self.inspect(False)["errors"][0])
        self.config["optimizations"]["uncompressNativeLibraries"]["alignment"] = "PAGE_ALIGNMENT_16K"
        self.base = self.base.replace("<application />", '<application android:debuggable="true" />')
        self.assertIn("debuggable", self.inspect(False)["errors"][0])

    def test_unaligned_secondary_segment_blocks_each_archive(self):
        for path in (self.direct, self.play, self.bundle):
            with zipfile.ZipFile(path, "a") as archive:
                prefix = "base/" if path == self.bundle else ""
                archive.writestr(prefix + "lib/x86_64/libbad.so", elf(62, (16384, 4096)))
        errors = self.inspect(False)["errors"]
        self.assertEqual(3, len(errors))
        self.assertTrue(all("libbad.so" in error and "0x1000" in error for error in errors))

    def test_invalid_load_headers_fail_closed(self):
        for data in (elf(62), elf(183, ()), elf(183, vaddr=4096), elf(183, (24576,)), elf(183)[:-1]):
            with self.subTest(data=data), self.assertRaises(ValueError):
                dist.load_alignments(io.BytesIO(data), len(data), "arm64-v8a")

    def test_tool_failures_and_missing_inputs_still_write_the_report(self):
        for self.failure in ("validate", "zipalign"):
            self.assertIn(self.failure, self.inspect(False)["errors"][0])
        self.failure = None
        self.direct.unlink()
        self.assertIn("Missing", self.inspect(False)["errors"][0])


if __name__ == "__main__":
    unittest.main()

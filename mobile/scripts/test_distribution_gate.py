"""Offline release wiring tests. No signing tools, key material or uploads."""

import hashlib
import os
from pathlib import Path
import re
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from check_unsigned import check_unsigned


WORKFLOWS = Path(__file__).resolve().parents[2] / ".github" / "workflows"
RECHECK = 'sha256sum --strict --check "$RUNNER_TEMP/verified-mobile.sha256"'
REJECTIONS = "UNSIGNED direct\nUNSIGNED play\nUNSIGNED bundle\n"


class UnsignedGateTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.paths = []
        self.inspection = {"ok": True, "artifacts": {}}
        for role, name in (("direct", "direct.apk"), ("play", "play.apk"), ("bundle", "play.aab")):
            path = self.root / name
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("payload", role)
            self.paths.append(path)
            self.inspection["artifacts"][role] = {
                "file": name, "ok": True, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            }

    def invoke(self, stderr, status=1):
        output = subprocess.CompletedProcess([], status, "", stderr)
        with patch.dict(os.environ, {"ANDROID_HOME": str(self.root), "NOT_FOR_JAVA": "unrelated"}, clear=True), \
                patch("check_unsigned.subprocess.run", return_value=output) as java:
            report = check_unsigned(self.paths, self.inspection)
        java.assert_called_once()
        command = java.call_args.args[0]
        self.assertEqual(["java", "-cp"], command[:2])
        self.assertEqual(self.root / "build-tools/36.0.0/lib/apksigner.jar", command[2])
        self.assertEqual(Path(__file__).with_name("VerifyDistribution.java").resolve(), command[3].resolve())
        self.assertEqual(self.paths, command[4:])
        self.assertEqual(java.call_args.kwargs["env"], {
            "ANDROID_DISTRIBUTION_CERT_SHA256": "a" * 64,
            "ANDROID_PLAY_UPLOAD_CERT_SHA256": "b" * 64,
        })
        return report

    def test_requires_independent_unsigned_rejections_from_production_verifier(self):
        self.assertEqual(["direct", "play", "bundle"], self.invoke(REJECTIONS)["unsignedRejected"])
        for diagnostic, status in (("UNSIGNED direct\n", 1), ("Missing or invalid pin\n", 1),
                                   ("compiler error\n", 1), (REJECTIONS, 0), (REJECTIONS, 2),
                                   (REJECTIONS.replace("UNSIGNED play", "REJECTED play"), 1)):
            with self.subTest(diagnostic=diagnostic, status=status), self.assertRaises(RuntimeError):
                self.invoke(diagnostic, status)

    def test_changed_or_not_inspected_bytes_do_not_count_as_rejection(self):
        self.inspection["ok"] = False
        with self.assertRaisesRegex(ValueError, "inspection did not pass"):
            self.invoke(REJECTIONS)
        self.inspection["ok"] = True
        self.paths[1].write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "play no longer matches"):
            self.invoke(REJECTIONS)


class WorkflowBindingsTest(unittest.TestCase):
    def test_candidate_checks_all_unsigned_outputs_and_uploads_reports_only(self):
        workflow = (WORKFLOWS / "mobile-play-candidate.yml").read_text(encoding="utf-8")
        self.assertIn("github.ref == 'refs/heads/review/v3-final-candidate'", workflow)
        self.assertNotRegex(workflow, r"secrets\.|build_signed\.py|rehearse-signers|keytool|jarsigner")
        self.assertIn(":validateSigning|:create.*Keystore", workflow)
        self.assertIn("--direct mobile/app/build/outputs/apk/direct/release/app-direct-release-unsigned.apk", workflow)
        self.assertIn("--play mobile/app/build/outputs/apk/play/release/app-play-release-unsigned.apk", workflow)
        self.assertIn("--bundle mobile/app/build/outputs/bundle/playRelease/app-play-release.aab", workflow)
        inspect = workflow.index('mobile/scripts/inspect-distribution.py "${args[@]}"')
        reject = workflow.index('mobile/scripts/check_unsigned.py "${args[@]}"')
        upload = workflow.index("uses: actions/upload-artifact@")
        self.assertLess(inspect, reject)
        self.assertLess(reject, upload)
        self.assertIn("--inspection review-results/android.json", workflow[reject:upload])
        self.assertIn("--report review-results/android.json", workflow[inspect:reject])
        self.assertNotIn("continue-on-error", workflow)
        paths = workflow[upload:].split("path: |", 1)[1].split("if-no-files-found:", 1)[0].split()
        self.assertTrue(paths)
        self.assertTrue(all(path.endswith((".json", ".xml", "task-graph.txt")) for path in paths))

    def test_only_approved_outputs_are_used_at_every_release_destination(self):
        workflow = (WORKFLOWS / "mobile-release.yml").read_text(encoding="utf-8")
        release = workflow.split("\n  release:\n", 1)[1]
        self.assertIn("needs: verify", release)
        self.assertNotRegex(release, r"continue-on-error|if:\s*(always|failure)\(")
        steps = re.split(r"(?m)^      - (?:name|uses): ", release)
        def step_containing(text):
            return next(i for i, step in enumerate(steps) if text in step)

        gate = step_containing("id: approved")
        self.assertLess(step_containing("mobile/scripts/release_version.py"), step_containing("scripts/build_signed.py"))
        self.assertLess(step_containing("scripts/build_signed.py"), gate)
        checks = steps[gate]
        commands = [
            'set -euo pipefail',
            'direct="mobile-artifacts/Kyara-Manager-Mobile-$VERSION.apk"',
            'cp mobile/app/build/outputs/apk/direct/release/app-direct-release.apk "$direct"',
            "play=mobile/app/build/outputs/apk/play/release/app-play-release.apk",
            "aab=mobile/app/build/outputs/bundle/playRelease/app-play-release.aab",
            'sha256sum "$direct" "$play" "$aab" > "$RUNNER_TEMP/verified-mobile.sha256"',
            'mobile/scripts/inspect-distribution.py --direct "$direct" --play "$play" --bundle "$aab"',
            'java -cp "$ANDROID_HOME/build-tools/36.0.0/lib/apksigner.jar" '
            'mobile/scripts/VerifyDistribution.java "$direct" "$play" "$aab"',
            "printf 'direct=%s\\nbundle=%s\\n' \"$direct\" \"$aab\" >> \"$GITHUB_OUTPUT\"",
        ]
        positions = [checks.index(command) for command in commands]
        self.assertEqual(sorted(positions), positions)
        self.assertNotIn("||", checks)
        self.assertEqual(1, release.count("actions/upload-artifact@"))
        self.assertEqual(1, release.count("softprops/action-gh-release@"))
        bundle = step_containing("actions/upload-artifact@")
        direct = step_containing("softprops/action-gh-release@")
        rolling = step_containing("gh release upload")
        self.assertLess(gate, bundle)
        self.assertLess(bundle, direct)
        self.assertLess(direct, rolling)
        for index in (bundle, direct):
            self.assertTrue(steps[index - 1].strip().endswith("run: " + RECHECK))
        self.assertIn("path: ${{ steps.approved.outputs.bundle }}", steps[bundle])
        self.assertIn("if-no-files-found: error", steps[bundle])
        self.assertIn("files: ${{ steps.approved.outputs.direct }}", steps[direct])
        self.assertIn("fail_on_unmatched_files: true", steps[direct])
        last = steps[rolling]
        self.assertIn("DIRECT_APK: ${{ steps.approved.outputs.direct }}", last)
        for cmd in ('gh release upload "$TAG" "$DIRECT_APK"', 'gh release create "$TAG" "$DIRECT_APK"'):
            self.assertLess(last.index(RECHECK), last.index(cmd))


if __name__ == "__main__":
    unittest.main()

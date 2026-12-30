"""Exercise the CWS gate without a checkout, network access or credentials."""
from contextlib import redirect_stdout
import io
import json
import unittest
from pathlib import Path
from unittest.mock import patch
import zipfile

from scripts import check_cws_release as gate

from scripts.check_cws_release import ROOT, package_digest, verify_package, verify_release


VERSION = "2.9.4"
TAG = "refs/tags/v" + VERSION
HEAD = "a" * 40
OTHER = "b" * 40
ENV = {
    "GITHUB_ACTIONS": "true", "GITHUB_EVENT_NAME": "push",
    "GITHUB_REPOSITORY": "H1B0B0/kyara-manager", "GITHUB_REF": TAG, "GITHUB_SHA": HEAD
}
PUSH = {"created": True, "deleted": False, "forced": False, "ref": TAG, "after": HEAD}


def archive(version=VERSION, worker=True):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w", zipfile.ZIP_DEFLATED) as package:
        package.writestr("manifest.json", json.dumps({
            "version": version, "manifest_version": 3,
            "background": {"service_worker": "background/service-worker.js"}
        }))
        if worker:
            package.writestr("background/service-worker.js", "// test")
    return stream.getvalue()


def metadata(version=VERSION):
    return [
        {"version": version},
        {"version": version, "packages": {"": {"version": version}}},
        {"manifest_version": 3, "version": version},
        archive(version)
    ]


def commits():
    return {"HEAD": HEAD, TAG: HEAD, HEAD: HEAD, "refs/remotes/origin/main": HEAD}


class ReleasePolicyTest(unittest.TestCase):
    def test_require_complete_history_and_increasing_numeric_version(self):
        for shallow, tags, ok in [("false", "v2.8.29\nv2.9.4", True),
                                  ("false", "v2.10.0\nv2.9.4", False),
                                  ("true", "v2.9.4", False)]:
            with self.subTest(tags=tags, shallow=shallow), \
                    patch.object(gate.subprocess, "check_output", side_effect=[shallow, tags]):
                if ok:
                    gate.check_history(VERSION)
                else:
                    with self.assertRaises(ValueError):
                        gate.check_history(VERSION)

    def test_exact_release_and_reused_artifact(self):
        inputs = metadata()
        version = verify_package(*inputs)
        self.assertEqual(version, VERSION)
        verify_release(ENV, PUSH, version, commits().__getitem__)
        digest = package_digest(inputs[-1])
        self.assertEqual(package_digest(inputs[-1], digest), digest)
        with self.assertRaises(ValueError):
            package_digest(inputs[-1] + b"changed", digest)

    def test_workflow_output_is_rechecked_in_a_second_checkout(self):
        package, lock, manifest, bundle = metadata()
        files = {
            "package.json": json.dumps(package), "package-lock.json": json.dumps(lock),
            "manifest.json": json.dumps(manifest), "kyara-manager-cws.zip": bundle,
            "push.json": json.dumps(PUSH)
        }
        with patch.object(gate, "resolve_commit", commits().__getitem__), \
             patch.object(gate.subprocess, "check_output", side_effect=lambda command, **kw:
                          "false" if command[1] == "rev-parse" else "v2.8.29\nv2.9.4"), \
             patch.object(Path, "read_bytes", lambda path: files[path.name]), \
             patch.object(gate.os, "environ", {**ENV, "GITHUB_EVENT_PATH": "push.json"}):
            output = io.StringIO()
            with patch("sys.argv", ["check_cws_release.py"]), redirect_stdout(output):
                gate.main()
            digest = package_digest(bundle)
            self.assertEqual(output.getvalue(), "sha256=" + digest + "\n")
            with patch("sys.argv", ["check_cws_release.py", "--expected-sha256", digest]), redirect_stdout(io.StringIO()):
                gate.main()
                files["kyara-manager-cws.zip"] += b"modified"
                with self.assertRaisesRegex(ValueError, "differs"):
                    gate.main()

    def test_annotated_tag_must_resolve_to_same_commit(self):
        refs = {**commits(), OTHER: HEAD}
        verify_release(ENV, {**PUSH, "after": OTHER}, VERSION, refs.__getitem__)
        refs[OTHER] = OTHER
        with self.assertRaises(ValueError):
            verify_release(ENV, {**PUSH, "after": OTHER}, VERSION, refs.__getitem__)

    def test_never_authorize_manual_runs_branches_or_other_channels(self):
        for event in ("workflow_dispatch", "pull_request", "schedule", "release"):
            with self.subTest(event=event), self.assertRaises(ValueError):
                verify_release({**ENV, "GITHUB_EVENT_NAME": event}, PUSH, VERSION, commits().__getitem__)
        for ref in ("refs/heads/main", "refs/heads/v2.9.4", "refs/tags/v2.9.4-rc1", "refs/tags/v2.9.5",
                    "refs/tags/v2.09.4", "refs/tags/mobile-v2.9.4", "refs/tags/desktop-v2.9.4"):
            with self.subTest(ref=ref), self.assertRaises(ValueError):
                verify_release({**ENV, "GITHUB_REF": ref}, {**PUSH, "ref": ref}, VERSION, commits().__getitem__)

    def test_reject_retagged_deleted_or_inconsistent_events(self):
        for fields in ({"created": False}, {"forced": True}, {"deleted": True}, {"ref": TAG + "0"}, {"after": ""}):
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                verify_release(ENV, {**PUSH, **fields}, VERSION, commits().__getitem__)
        for fields in ({"GITHUB_ACTIONS": "false"}, {"GITHUB_REPOSITORY": "fork/kyara-manager"}, {"GITHUB_SHA": ""}):
            with self.subTest(fields=fields), self.assertRaises(ValueError):
                verify_release({**ENV, **fields}, PUSH, VERSION, commits().__getitem__)

    def test_commit_mismatch_in_each_source_is_fatal(self):
        for ref in commits():
            refs = {**commits(), ref: OTHER}
            with self.subTest(ref=ref), self.assertRaises(ValueError):
                verify_release(ENV, PUSH, VERSION, refs.__getitem__)

    def test_reject_versions_chrome_or_the_updater_cannot_use(self):
        for version in ("0.0.0", "1.0", "1.0.0.1", "02.1.0", "1.0.65536", "1.2.3-beta", "v2.9.4"):
            with self.subTest(version=version), self.assertRaises(ValueError):
                verify_package(*metadata(version))

    def test_every_version_and_the_packaged_worker_are_required(self):
        for index in range(3):
            inputs = metadata()
            inputs[index]["version"] = "2.8.29"
            with self.subTest(index=index), self.assertRaises(ValueError):
                verify_package(*inputs)
        inputs = metadata()
        inputs[1]["packages"][""]["version"] = "2.8.29"
        with self.assertRaises(ValueError):
            verify_package(*inputs)
        for bad_zip in (archive("2.8.29"), archive(worker=False), b"corrupt"):
            with self.assertRaises((ValueError, zipfile.BadZipFile)):
                verify_package(*metadata()[:-1], bad_zip)

    def test_workflow_keeps_the_build_unprivileged_and_both_publishers_behind_the_gate(self):
        workflow = (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8")
        build, publish = workflow.split("\n  publish:\n")
        self.assertNotIn("contents: write", build)
        self.assertNotIn("secrets.", build)
        self.assertNotIn("continue-on-error", build)
        self.assertLess(build.index("verify-cws-signature.mjs"), build.index("check_cws_release.py >>"))
        self.assertLess(build.index("if: success() && steps.release-check.outputs.sha256 != ''"),
                        build.index("actions/upload-artifact"))
        self.assertLess(publish.index("verify-cws-signature.mjs"), publish.index("action-gh-release"))
        self.assertNotIn("publish_cws", workflow)
        self.assertIn("github.event_name == 'push'", publish.split("steps:")[0])
        self.assertIn("needs.build-and-test.outputs.cws_sha256 != ''", publish.split("steps:")[0])
        self.assertNotIn("workflow_dispatch", publish)
        self.assertNotIn("continue-on-error", publish)
        self.assertLess(publish.index("--expected-sha256"), publish.index("action-gh-release"))
        self.assertLess(publish.index("action-gh-release"), publish.index("secrets.CHROME_"))
        self.assertLess(publish.index("secrets.CHROME_"), publish.index("node scripts/publish-cws.mjs"))


if __name__ == "__main__":
    unittest.main()

import base64
from pathlib import Path
import unittest
from unittest.mock import patch

from build_signed import build, plan, FIELDS


class SigningPlanTest(unittest.TestCase):
    def setUp(self):
        self.env = {"ANDROID_DISTRIBUTION_CERT_SHA256": "a" * 64,
                    "ANDROID_PLAY_UPLOAD_CERT_SHA256": "b" * 64,
                    "ANDROID_KEYSTORE_PATH": "never-use-this"}
        for prefix in ("ANDROID_", "ANDROID_PLAY_UPLOAD_"):
            for field in FIELDS:
                self.env[prefix + field] = base64.b64encode(prefix.encode()).decode()

    def test_require_every_field_before_building(self):
        for name in self.env.keys() - {"ANDROID_KEYSTORE_PATH"}:
            with self.subTest(name=name), self.assertRaises(ValueError):
                plan({**self.env, name: ""})

    def test_share_only_with_matching_explicit_pins(self):
        self.env["ANDROID_PLAY_UPLOAD_CERT_SHA256"] = ":".join(["AA"] * 32)
        self.env.pop("ANDROID_PLAY_UPLOAD_KEYSTORE_BASE64")
        self.assertEqual(list(plan(self.env).values()), [[
            ":app:assembleDirectRelease", ":app:assemblePlayRelease", ":app:bundlePlayRelease"]])

    def test_isolate_gradle_processes_and_delete_stores(self):
        paths = []

        def gradle(cmd, env, **kwargs):
            path = Path(env["ANDROID_KEYSTORE_PATH"])
            prefix = "ANDROID_" if not paths else "ANDROID_PLAY_UPLOAD_"
            self.assertEqual(path.read_bytes(), prefix.encode())
            self.assertEqual(env["ANDROID_KEY_ALIAS"], self.env[prefix + "KEY_ALIAS"])
            self.assertFalse(any(k.startswith("ANDROID_PLAY_UPLOAD_") or k.endswith("BASE64") for k in env))
            self.assertEqual(cmd[3:], plan(self.env)[prefix])
            paths.append(path)

        with patch("build_signed.subprocess.run", side_effect=gradle):
            build(self.env)
        self.assertEqual(len(set(paths)), 2)
        self.assertFalse(any(path.exists() for path in paths))

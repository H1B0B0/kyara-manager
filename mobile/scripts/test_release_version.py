import unittest

from release_version import source_version, validate


class ReleaseVersionTest(unittest.TestCase):
    def setUp(self):
        self.args = dict(version="1.4.0", code=19, ref="refs/tags/mobile-v1.4.0", commit="head",
                         main="head", previous=[("1.3.4", 17), ("1.3.5", 18)],
                         pins={"ANDROID_DISTRIBUTION_CERT_SHA256": "f3480f0241618d3102ce9913f2d4404c3a81851fb7b78e70cb946994c435538a",
                               "ANDROID_PLAY_UPLOAD_CERT_SHA256": "b" * 64})

    def test_exact_tag(self):
        validate(**self.args)

    def test_wrong_direct_certificate_blocked_even_if_well_formed(self):
        self.args["pins"]["ANDROID_DISTRIBUTION_CERT_SHA256"] = "a" * 64
        with self.assertRaisesRegex(ValueError, "mobile-v1.3.4"):
            validate(**self.args)

    def test_wrong_ref_or_version(self):
        for invalid in (dict(ref="refs/heads/main"), dict(ref="refs/tags/mobile-v1.4.1"),
                        dict(ref="refs/tags/mobile-v1.4.0-rc"), dict(commit="stale"),
                        dict(version="1.3.5", ref="refs/tags/mobile-v1.3.5"), dict(code=18)):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                validate(**{**self.args, **invalid})

    def test_both_pins_required(self):
        for name in self.args["pins"]:
            for value in ("", "A" * 63, "Z" * 64):
                with self.subTest(name=name, value=value), self.assertRaises(ValueError):
                    validate(**{**self.args, "pins": {**self.args["pins"], name: value}})

    def test_variant_override_refused(self):
        text = 'versionName = "1.4.0"\n versionCode = 19\n'
        self.assertEqual(source_version(text), ("1.4.0", 19))
        for override in ('versionCode = 18', 'versionName = "1.3.5"'):
            with self.assertRaises(ValueError):
                source_version(text + override)

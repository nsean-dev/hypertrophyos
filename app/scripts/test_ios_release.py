"""Regression coverage for release input, signing-profile, and exported IPA checks."""

from copy import deepcopy
import base64
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
import hashlib
import importlib.util
import io
from pathlib import Path
import plistlib
import tempfile
import unittest
from unittest.mock import patch
import zipfile

spec = importlib.util.spec_from_file_location("ios_release", Path(__file__).with_name("ios-release.py"))
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


class ReleaseValidationTests(unittest.TestCase):
    def setUp(self):
        self.env = {"IOS_VERSION": "1.0.0", "IOS_BUNDLE_ID": "com.example.hypertrophyos",
                    "APPLE_TEAM_ID": "AB12345678", "GITHUB_RUN_NUMBER": "12", "GITHUB_RUN_ATTEMPT": "2",
                    "IOS_DISTRIBUTION_P12_BASE64": "fake-p12", "IOS_DISTRIBUTION_P12_PASSWORD": "secret-value",
                    "IOS_PROVISION_PROFILE_BASE64": "fake-profile"}
        self.config = release.release_config(self.env)
        self.now = datetime(2026, 10, 3, tzinfo=timezone.utc)
        self.profile = {
            "UUID": "12345678-1234-1234-1234-123456789012", "TeamIdentifier": ["AB12345678"],
            "ApplicationIdentifierPrefix": ["OLD1234567"],
            "ExpirationDate": (self.now + timedelta(days=30)).replace(tzinfo=None),
            "DeveloperCertificates": [b"a distribution certificate"],
            "Entitlements": {"application-identifier": "OLD1234567.com.example.hypertrophyos",
                             "com.apple.developer.team-identifier": "AB12345678", "get-task-allow": False},
        }

    def test_archive_only_does_not_need_app_store_connect_key(self):
        self.assertFalse(self.config["upload"])
        self.assertEqual(self.config["build"], "12.2")
        self.env["IOS_BUILD_NUMBER"] = "15.0.3"
        self.assertEqual(release.release_config(self.env)["build"], "15.0.3")

    def test_upload_requires_api_credentials_without_echoing_secret_values(self):
        self.env["IOS_UPLOAD_TO_TESTFLIGHT"] = "true"
        with self.assertRaises(ValueError) as error:
            release.release_config(self.env)
        self.assertIn("ASC_API_PRIVATE_KEY", str(error.exception))
        self.assertNotIn("secret-value", str(error.exception))
        self.env.update({"ASC_API_KEY_ID": "KEY1234567", "ASC_API_ISSUER_ID": self.profile["UUID"],
                         "ASC_API_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----"})
        self.assertTrue(release.release_config(self.env)["upload"])
        # The post-export check runs without signing secrets in its environment.
        public_env = {key: value for key, value in self.env.items() if key.startswith(("IOS_VERSION", "IOS_BUNDLE", "IOS_BUILD", "IOS_UPLOAD", "APPLE_", "GITHUB_"))}
        self.assertEqual(release.release_config(public_env, require_credentials=False), release.release_config(self.env))

    def test_rejects_invalid_versions_build_numbers_and_injected_settings(self):
        cases = [("IOS_VERSION", "1.0"), ("IOS_VERSION", "1.0.0\nSETTING = value"),
                 ("IOS_VERSION", "1.\u0660.0"),
                 ("IOS_BUILD_NUMBER", "0"), ("IOS_BUILD_NUMBER", "10000"),
                 ("IOS_BUILD_NUMBER", "1.100"), ("IOS_BUILD_NUMBER", "1.1.1.1"),
                 ("IOS_BUILD_NUMBER", "1-beta"), ("APPLE_TEAM_ID", "abc"),
                 ("IOS_BUNDLE_ID", "com.example.*"), ("IOS_BUNDLE_ID", "com.example//comment"),
                 ("IOS_UPLOAD_TO_TESTFLIGHT", "yes")]
        for key, value in cases:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                release.release_config({**self.env, key: value})

    def test_app_id_prefix_can_differ_from_team_id(self):
        self.assertEqual(release.validate_profile(self.profile, self.config, self.now), self.profile["UUID"])

    def test_rejects_incompatible_or_expired_profiles(self):
        cases = [("TeamIdentifier", ["ZZ12345678"]), ("ProvisionedDevices", []),
                 ("ProvisionsAllDevices", True), ("ExpirationDate", self.now - timedelta(seconds=1)),
                 ("ExpirationDate", None), ("UUID", "../../another-file"), ("DeveloperCertificates", [])]
        for key, value in cases:
            with self.subTest(key=key), self.assertRaises(ValueError):
                release.validate_profile({**self.profile, key: value}, self.config, self.now)
        for key, value in [("get-task-allow", True), ("application-identifier", "OLD1234567.com.example.*"),
                           ("com.apple.developer.team-identifier", "ZZ12345678")]:
            profile = deepcopy(self.profile)
            profile["Entitlements"][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                release.validate_profile(profile, self.config, self.now)

    def test_signing_identity_must_be_valid_distribution_certificate_in_profile(self):
        digest = hashlib.sha1(self.profile["DeveloperCertificates"][0]).hexdigest().upper()
        identities = f'  1) {"F" * 40} "Apple Distribution: Other"\n  2) {digest} "Apple Distribution: Example"\n  2 valid identities found'
        self.assertEqual(release.signing_identity(self.profile, identities), digest)
        for identities in ["0 valid identities found", f'{digest} "Apple Development: Example"',
                           f'{"F" * 40} "Apple Distribution: Other"']:
            with self.subTest(identities=identities), self.assertRaises(ValueError):
                release.signing_identity(self.profile, identities)

    def test_export_preserves_verified_version_and_exact_profile_mapping(self):
        options = release.export_options(self.config, self.profile["UUID"], "F" * 40)
        self.assertEqual(plistlib.loads(plistlib.dumps(options)), options)
        self.assertEqual(options["method"], "app-store-connect")
        self.assertEqual(options["provisioningProfiles"], {self.config["bundle"]: self.profile["UUID"]})
        self.assertFalse(options["manageAppVersionAndBuildNumber"])

    def test_exported_ipa_checks_actual_bundled_metadata_and_manifest(self):
        info = {"CFBundleIdentifier": self.config["bundle"], "CFBundleShortVersionString": "1.0.0",
                "CFBundleVersion": "12.2", "ITSAppUsesNonExemptEncryption": False,
                "NSCameraUsageDescription": "Take a progress photo when you choose."}
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "App.ipa"
            def write_ipa(metadata, manifest=True):
                with zipfile.ZipFile(path, "w") as archive:
                    archive.writestr("Payload/App.app/Info.plist", plistlib.dumps(metadata))
                    if manifest:
                        archive.writestr("Payload/App.app/PrivacyInfo.xcprivacy", plistlib.dumps({}))
            write_ipa(info)
            release.verify_ipa(path, self.config)
            for key, value in [("CFBundleIdentifier", "com.wrong.app"), ("CFBundleVersion", "1"),
                               ("CFBundleShortVersionString", "1.1.0"), ("ITSAppUsesNonExemptEncryption", True)]:
                write_ipa({**info, key: value})
                with self.subTest(key=key), self.assertRaises(ValueError):
                    release.verify_ipa(path, self.config)
            for purpose in [None, "", "  ", False]:
                metadata = {**info, "NSCameraUsageDescription": purpose}
                if purpose is None:
                    del metadata["NSCameraUsageDescription"]
                write_ipa(metadata)
                with self.subTest(camera_purpose=purpose), self.assertRaisesRegex(ValueError, "camera purpose text"):
                    release.verify_ipa(path, self.config)
            write_ipa(info, manifest=False)
            with self.assertRaisesRegex(ValueError, "privacy manifest"):
                release.verify_ipa(path, self.config)

    def test_security_failures_never_print_password_arguments_or_tool_output(self):
        result = type("Result", (), {"returncode": 1, "stdout": b"secret-value", "stderr": b"secret-value"})()
        with patch.object(release.subprocess, "run", return_value=result), self.assertRaises(ValueError) as error:
            release.security("import", "file.p12", "-P", "secret-value")
        self.assertNotIn("secret-value", str(error.exception))

    def test_prepare_keeps_credentials_private_and_configures_matching_signing(self):
        env = {**self.env, "IOS_UPLOAD_TO_TESTFLIGHT": "true", "ASC_API_KEY_ID": "KEY1234567",
               "ASC_API_ISSUER_ID": self.profile["UUID"],
               "ASC_API_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----",
               "IOS_DISTRIBUTION_P12_BASE64": base64.b64encode(b"fake p12").decode(),
               "IOS_PROVISION_PROFILE_BASE64": base64.b64encode(b"fake mobileprovision").decode()}
        profile = {**self.profile, "ExpirationDate": datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=30)}
        digest = hashlib.sha1(profile["DeveloperCertificates"][0]).hexdigest().upper()
        def security_result(*args):
            if args[0] == "cms":
                return plistlib.dumps(profile)
            if args[0] == "find-identity":
                return f'{digest} "Apple Distribution: Example"'.encode()
            if args[0] == "list-keychains" and "-s" not in args:
                return b'"/path with spaces/login.keychain-db"'
            return b""
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            signing = root / "signing"
            paths = [root / "legacy/profile.mobileprovision", root / "current/profile.mobileprovision"]
            output = io.StringIO()
            with patch.object(release, "security", side_effect=security_result) as security_mock, \
                    patch.object(release, "profile_paths", return_value=paths), \
                    patch.object(release.Path, "home", return_value=root), redirect_stdout(output):
                release.prepare(env, signing)
            options = plistlib.loads((signing / "ExportOptions.plist").read_bytes())
            self.assertEqual(options["signingCertificate"], digest)
            settings = (signing / "Signing.xcconfig").read_text()
            self.assertIn("PRODUCT_BUNDLE_IDENTIFIER = com.example.hypertrophyos\n", settings)
            self.assertIn("CURRENT_PROJECT_VERSION = 12.2\n", settings)
            self.assertNotIn("secret-value", settings + output.getvalue())
            api_key = root / ".appstoreconnect/private_keys/AuthKey_KEY1234567.p8"
            for path in [signing / "distribution.p12", signing / "profile.mobileprovision", api_key, *paths]:
                self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            security_mock.assert_any_call("list-keychains", "-d", "user", "-s", str(signing / "signing.keychain-db"), "/path with spaces/login.keychain-db")

    def test_bad_base64_is_rejected_without_installing_signing_credentials(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(release, "security") as security_mock:
            with self.assertRaisesRegex(ValueError, "Invalid base64 in IOS_DISTRIBUTION_P12_BASE64"):
                release.prepare({**self.env, "IOS_DISTRIBUTION_P12_BASE64": "not base64!"}, Path(directory))
            security_mock.assert_not_called()

    def test_cleanup_removes_credential_files_even_if_keychain_deletion_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            signing = root / "signing"
            signing.mkdir()
            (signing / "signing.keychain-db").touch()
            (signing / "profile-uuid.txt").write_text(self.profile["UUID"])
            profile = root / "profile.mobileprovision"
            profile.touch()
            api_key = root / "key.p8"
            api_key.touch()
            (signing / "api-key-path.txt").write_text(str(api_key))
            with patch.object(release, "profile_paths", return_value=[profile]), patch.object(release, "security", side_effect=ValueError("failure")):
                with self.assertRaises(ValueError):
                    release.cleanup(signing)
            self.assertFalse(profile.exists())
            self.assertFalse(api_key.exists())
            self.assertFalse(signing.exists())


if __name__ == "__main__":
    unittest.main()

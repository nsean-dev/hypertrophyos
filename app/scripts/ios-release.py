"""Prepare and verify the manually signed iOS release; uses only the Python stdlib."""

import base64
import hashlib
import os
from pathlib import Path
import plistlib
import re
import secrets
import shlex
import shutil
import subprocess
import sys
from datetime import datetime, timezone
import zipfile


UUID_PATTERN = r"[A-Fa-f0-9]{8}(?:-[A-Fa-f0-9]{4}){3}-[A-Fa-f0-9]{12}"
# The rest-timer Live Activity widget extension; its bundle id must extend the app's.
WIDGET_SUFFIX = ".RestTimerWidget"
WIDGET_APPEX = "RestTimerWidgetExtension.appex"


def release_config(env, require_credentials=True):
    required = ["IOS_VERSION", "IOS_BUNDLE_ID", "APPLE_TEAM_ID"]
    if require_credentials:
        required += ["IOS_DISTRIBUTION_P12_BASE64", "IOS_DISTRIBUTION_P12_PASSWORD", "IOS_PROVISION_PROFILE_BASE64",
                     "IOS_WIDGET_PROVISION_PROFILE_BASE64"]
    upload = env.get("IOS_UPLOAD_TO_TESTFLIGHT", "false")
    if upload not in ("true", "false"):
        raise ValueError("IOS_UPLOAD_TO_TESTFLIGHT must be true or false")
    if upload == "true" and require_credentials:
        required += ["ASC_API_KEY_ID", "ASC_API_ISSUER_ID", "ASC_API_PRIVATE_KEY"]
    missing = [key for key in required if not env.get(key, "").strip()]
    if missing:
        raise ValueError("Missing release configuration: " + ", ".join(missing))

    patterns = {
        "IOS_VERSION": r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)",
        "IOS_BUNDLE_ID": r"[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+",
        "APPLE_TEAM_ID": r"[A-Z0-9]{10}",
    }
    if upload == "true" and require_credentials:
        patterns.update({"ASC_API_KEY_ID": r"[A-Z0-9]{10}", "ASC_API_ISSUER_ID": UUID_PATTERN})
        if "-----BEGIN PRIVATE KEY-----" not in env["ASC_API_PRIVATE_KEY"]:
            raise ValueError("ASC_API_PRIVATE_KEY must contain the contents of the .p8 file")
    for key, pattern in patterns.items():
        if not re.fullmatch(pattern, env[key]):
            raise ValueError("Invalid " + key)

    build = env.get("IOS_BUILD_NUMBER") or (
        env.get("GITHUB_RUN_NUMBER", "") + "." + env.get("GITHUB_RUN_ATTEMPT", "")
    )
    # Apple's CFBundleVersion: at most 4/2/2 digits; the first component is positive.
    if not re.fullmatch(r"[1-9][0-9]{0,3}(?:\.(?:0|[1-9][0-9]?)){0,2}", build):
        raise ValueError("Invalid IOS_BUILD_NUMBER; use a positive 4-digit component and up to two 2-digit components")
    return {"version": env["IOS_VERSION"], "build": build, "bundle": env["IOS_BUNDLE_ID"],
            "team": env["APPLE_TEAM_ID"], "upload": upload == "true"}


def validate_profile(profile, config, now=None, bundle=None, require_healthkit=False):
    bundle = bundle or config["bundle"]
    entitlements = profile.get("Entitlements", {})
    # The app signs with the HealthKit entitlement (optional Apple Health write-through), so its
    # profile must carry the capability or the archive fails with an opaque Xcode error.
    if require_healthkit and entitlements.get("com.apple.developer.healthkit") is not True:
        raise ValueError("The app provisioning profile lacks HealthKit; enable HealthKit on the App ID and regenerate the profile")
    if profile.get("TeamIdentifier") != [config["team"]] or entitlements.get("com.apple.developer.team-identifier") != config["team"]:
        raise ValueError("Provisioning profile does not match APPLE_TEAM_ID")
    # Older Apple accounts can have an App ID prefix different from their Team ID.
    identifiers = [prefix + "." + bundle for prefix in profile.get("ApplicationIdentifierPrefix", [])]
    if entitlements.get("application-identifier") not in identifiers:
        raise ValueError("Provisioning profile does not match " + bundle + " exactly")
    if entitlements.get("get-task-allow") is not False or "ProvisionedDevices" in profile or profile.get("ProvisionsAllDevices"):
        raise ValueError("Use an App Store distribution profile, not a development, ad hoc, or enterprise profile")
    expires = profile.get("ExpirationDate")
    if not isinstance(expires, datetime) or expires.replace(tzinfo=timezone.utc) <= (now or datetime.now(timezone.utc)):
        raise ValueError("Provisioning profile is expired or has no valid expiration date")
    uuid = profile.get("UUID", "")
    if not re.fullmatch(UUID_PATTERN, uuid):
        raise ValueError("Provisioning profile UUID is invalid")
    if not profile.get("DeveloperCertificates"):
        raise ValueError("Provisioning profile has no signing certificates")
    return uuid


def signing_identity(profile, identities):
    permitted = {hashlib.sha1(cert).hexdigest().upper() for cert in profile["DeveloperCertificates"]}
    for digest, name in re.findall(r'([A-Fa-f0-9]{40})\s+"([^"]+)"', identities):
        if digest.upper() in permitted and name.startswith(("Apple Distribution:", "iPhone Distribution:")):
            return digest.upper()
    raise ValueError("The imported distribution certificate does not match the provisioning profile or is not valid")


def export_options(config, uuid, identity, widget_uuid):
    return {"method": "app-store-connect", "destination": "export", "signingStyle": "manual",
            "teamID": config["team"], "signingCertificate": identity,
            "provisioningProfiles": {config["bundle"]: uuid, config["bundle"] + WIDGET_SUFFIX: widget_uuid},
            "manageAppVersionAndBuildNumber": False, "stripSwiftSymbols": True}


def security(*args):
    result = subprocess.run(["security", *args], capture_output=True, check=False)
    if result.returncode:
        # Command arguments may contain passwords. Never print the command or its output.
        raise ValueError("macOS security " + args[0] + " failed; check the certificate, its password, and signing setup")
    return result.stdout


def profile_paths(uuid):
    return [Path.home() / "Library" / directory / "Provisioning Profiles" / (uuid + ".mobileprovision")
            for directory in ("MobileDevice", "Developer/Xcode/UserData")]


def prepare(env, directory):
    config = release_config(env)
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    for name, key in [("distribution.p12", "IOS_DISTRIBUTION_P12_BASE64"), ("profile.mobileprovision", "IOS_PROVISION_PROFILE_BASE64"),
                      ("widget.mobileprovision", "IOS_WIDGET_PROVISION_PROFILE_BASE64")]:
        try:
            content = base64.b64decode("".join(env[key].split()), validate=True)
        except ValueError:
            raise ValueError("Invalid base64 in " + key) from None
        path = directory / name
        path.write_bytes(content)
        path.chmod(0o600)

    profile = plistlib.loads(security("cms", "-D", "-i", str(directory / "profile.mobileprovision")))
    uuid = validate_profile(profile, config, require_healthkit=True)
    widget_profile = plistlib.loads(security("cms", "-D", "-i", str(directory / "widget.mobileprovision")))
    widget_uuid = validate_profile(widget_profile, config, bundle=config["bundle"] + WIDGET_SUFFIX)
    if widget_uuid == uuid:
        raise ValueError("The widget extension needs its own provisioning profile")
    # Record installed file names before copying so cleanup also handles partial failures.
    (directory / "profile-uuid.txt").write_text(uuid + "\n" + widget_uuid + "\n")
    for source, profile_uuid in [("profile.mobileprovision", uuid), ("widget.mobileprovision", widget_uuid)]:
        for path in profile_paths(profile_uuid):
            path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(directory / source, path)
            path.chmod(0o600)

    keychain = str(directory / "signing.keychain-db")
    password = secrets.token_urlsafe(32)
    security("create-keychain", "-p", password, keychain)
    security("set-keychain-settings", "-lut", "21600", keychain)
    security("unlock-keychain", "-p", password, keychain)
    security("import", str(directory / "distribution.p12"), "-k", keychain,
             "-P", env["IOS_DISTRIBUTION_P12_PASSWORD"], "-T", "/usr/bin/codesign", "-T", "/usr/bin/security")
    security("set-key-partition-list", "-S", "apple-tool:,apple:,codesign:", "-s", "-k", password, keychain)
    existing = shlex.split(security("list-keychains", "-d", "user").decode())
    security("list-keychains", "-d", "user", "-s", keychain, *existing)
    identities = security("find-identity", "-v", "-p", "codesigning", keychain).decode()
    identity = signing_identity(profile, identities)
    try:
        same_certificate = signing_identity(widget_profile, identities) == identity
    except ValueError:
        same_certificate = False
    if not same_certificate:
        raise ValueError("The app and widget provisioning profiles must use the same distribution certificate")

    # Applied to every target: the project derives each target's bundle id and profile from these
    # HOS_* values (App: HOS_BUNDLE_ID; widget: HOS_BUNDLE_ID + WIDGET_SUFFIX).
    settings = {"CODE_SIGN_STYLE": "Manual", "DEVELOPMENT_TEAM": config["team"],
                "CODE_SIGN_IDENTITY": identity, "HOS_BUNDLE_ID": config["bundle"],
                "HOS_APP_PROFILE": uuid, "HOS_WIDGET_PROFILE": widget_uuid,
                "MARKETING_VERSION": config["version"], "CURRENT_PROJECT_VERSION": config["build"]}
    (directory / "Signing.xcconfig").write_text("".join(key + " = " + value + "\n" for key, value in settings.items()))
    (directory / "ExportOptions.plist").write_bytes(plistlib.dumps(export_options(config, uuid, identity, widget_uuid)))
    if config["upload"]:
        key_path = Path.home() / ".appstoreconnect/private_keys" / ("AuthKey_" + env["ASC_API_KEY_ID"] + ".p8")
        key_path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        (directory / "api-key-path.txt").write_text(str(key_path))
        key_path.write_text(env["ASC_API_PRIVATE_KEY"])
        key_path.chmod(0o600)
    print("Prepared temporary App Store signing credentials.")


def verify_ipa(path, config):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        infos = [name for name in names if re.fullmatch(r"Payload/[^/]+\.app/Info\.plist", name)]
        if len(infos) != 1:
            raise ValueError("Expected exactly one application in the IPA")
        info = plistlib.loads(archive.read(infos[0]))
        expected = {"CFBundleIdentifier": config["bundle"], "CFBundleShortVersionString": config["version"],
                    "CFBundleVersion": config["build"], "ITSAppUsesNonExemptEncryption": False}
        if any(info.get(key) != value for key, value in expected.items()):
            raise ValueError("Exported IPA identity, version, build number, or encryption declaration does not match the release")
        if infos[0].replace("Info.plist", "PrivacyInfo.xcprivacy") not in names:
            raise ValueError("The exported IPA is missing the app privacy manifest")
        if info.get("NSSupportsLiveActivities") is not True:
            raise ValueError("The exported IPA does not declare Live Activity support")
        widget_plist = infos[0].replace("Info.plist", "PlugIns/" + WIDGET_APPEX + "/Info.plist")
        if widget_plist not in names:
            raise ValueError("The exported IPA is missing the rest-timer widget extension")
        widget = plistlib.loads(archive.read(widget_plist))
        widget_expected = {"CFBundleIdentifier": config["bundle"] + WIDGET_SUFFIX,
                           "CFBundleShortVersionString": config["version"], "CFBundleVersion": config["build"]}
        if any(widget.get(key) != value for key, value in widget_expected.items()):
            raise ValueError("The widget extension's identity or version does not match the app")
        camera_purpose = info.get("NSCameraUsageDescription")
        if not isinstance(camera_purpose, str) or not camera_purpose.strip():
            raise ValueError("The exported IPA is missing the camera purpose text required by the progress-photo picker")


def cleanup(directory):
    keychain = directory / "signing.keychain-db"
    try:
        if keychain.exists():
            security("delete-keychain", str(keychain))
    finally:
        uuid_file = directory / "profile-uuid.txt"
        if uuid_file.exists():
            for uuid in uuid_file.read_text().split():
                for path in profile_paths(uuid):
                    path.unlink(missing_ok=True)
        api_key_file = directory / "api-key-path.txt"
        if api_key_file.exists():
            Path(api_key_file.read_text()).unlink(missing_ok=True)
        shutil.rmtree(directory, ignore_errors=True)


def main():
    action = sys.argv[1]
    if action == "validate":
        release_config(os.environ)
        print("Release configuration is valid. Signing is checked when credentials are installed.")
        return
    directory = Path(os.environ["RUNNER_TEMP"]) / "hypertrophyos-ios-signing"
    if action == "prepare":
        prepare(os.environ, directory)
    elif action == "cleanup":
        cleanup(directory)
    elif action == "verify-ipa":
        paths = list((Path(os.environ["RUNNER_TEMP"]) / "hypertrophyos-ios-release/export").glob("*.ipa"))
        if len(paths) != 1:
            raise ValueError("Expected exactly one exported IPA")
        verify_ipa(paths[0], release_config(os.environ, require_credentials=False))
        with open(os.environ["GITHUB_ENV"], "a") as output:
            output.write("IOS_IPA_PATH=" + str(paths[0]) + "\n")
        print("Verified exported IPA identity, version, widget extension, encryption declaration, privacy manifest, and camera purpose text.")
    else:
        raise ValueError("Unknown iOS release action")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, plistlib.InvalidFileException, zipfile.BadZipFile) as error:
        print("iOS release: " + str(error), file=sys.stderr)
        sys.exit(1)

# iOS release and TestFlight

The **iOS release** GitHub Actions workflow creates a signed App Store IPA from the existing
Capacitor app. It runs only when manually dispatched. Upload to TestFlight defaults to **off**;
creating an archive alone does not publish or upload the app. A successful upload puts a build in
App Store Connect for processing; it does not submit App Store review or publish a release.

The unsigned **iOS build** workflow checks both a Debug simulator build and a device Release
archive on native-related PRs. The signed workflow also runs lint, app tests, DST regressions,
release-validation tests, and the public-build content check before installing signing credentials.

## One-time Apple setup

1. Enroll in the Apple Developer Program and accept the current agreements. Register the final
   explicit bundle ID in [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list).
   `com.hypertrophyos.app` is a default, not a claim that this ID has been registered. Use the same ID
   throughout signing and App Store Connect; changing it after release creates a different app.
   Also register the rest-timer widget extension's explicit ID: the app ID plus `.RestTimerWidget`
   (for example `com.hypertrophyos.app.RestTimerWidget`). It draws the Lock Screen and Dynamic
   Island rest countdown (Live Activity) and needs no extra capabilities.
   On the **app** ID (not the widget), enable the **HealthKit** capability: the app signs with the
   HealthKit entitlement for the optional "Save workouts to Apple Health" setting. Create or
   regenerate the app profile after enabling it; the release check rejects a profile without it.
2. Create the HypertrophyOS app record in [App Store Connect](https://appstoreconnect.apple.com/),
   choosing that bundle ID. Set the primary language, SKU, and required account/contact details.
3. Create an **Apple Distribution** certificate with its private key and export a password-protected
   `.p12`. A Mac with Keychain Access can export it. Without a Mac, use OpenSSL in a private working
   directory outside the repository:

   ```bash
   openssl genrsa -aes256 -out apple-distribution.key 2048
   openssl req -new -key apple-distribution.key -out apple-distribution.csr -subj '/CN=HypertrophyOS Distribution'
   ```

   Upload the CSR when creating the Apple Distribution certificate in the developer portal, then
   download `distribution.cer` and run:

   ```bash
   openssl x509 -inform DER -in distribution.cer -out distribution.pem
   openssl pkcs12 -export -inkey apple-distribution.key -in distribution.pem -out distribution.p12
   ```

   Keep the private key, `.p12`, and passwords privately backed up. The export password is the
   password used by the workflow; it can differ from the private-key password.
4. Create an **App Store Connect distribution provisioning profile** for the explicit bundle ID
   and that certificate, and download the `.mobileprovision` file. Create a second one, with the
   same certificate, for the widget extension's ID. Development, ad hoc, wildcard,
   and enterprise profiles are rejected. Renew expired profiles/certificates before building.
5. For TestFlight upload, create a **team App Store Connect API key** under Users and Access →
   Integrations, with an App Manager or Admin role. Save its key ID, issuer UUID, and downloaded
   `.p8` private key. This key authenticates upload; it does not replace the signing certificate.

## GitHub configuration

Create a GitHub environment named **`ios-release`** under repository Settings → Environments.
Add these environment variables and secrets. No credential belongs in source control or a PR.

| Kind | Name | Value |
|---|---|---|
| Variable | `IOS_BUNDLE_ID` | Registered explicit bundle ID |
| Variable | `APPLE_TEAM_ID` | Apple Developer Team ID (10 characters) |
| Secret | `IOS_DISTRIBUTION_P12_BASE64` | Base64-encoded password-protected distribution `.p12`, including its private key |
| Secret | `IOS_DISTRIBUTION_P12_PASSWORD` | Nonempty `.p12` export password |
| Secret | `IOS_PROVISION_PROFILE_BASE64` | Base64-encoded App Store distribution `.mobileprovision` |
| Secret | `IOS_WIDGET_PROVISION_PROFILE_BASE64` | Base64-encoded App Store distribution `.mobileprovision` for `<bundle ID>.RestTimerWidget` |
| Secret, upload only | `ASC_API_KEY_ID` | App Store Connect API key ID (10 characters) |
| Secret, upload only | `ASC_API_ISSUER_ID` | Team API key issuer UUID |
| Secret, upload only | `ASC_API_PRIVATE_KEY` | Full `.p8` file contents, including header/footer and newlines |

Base64 whitespace is accepted. With GitHub CLI, the binary files can be encoded straight into
the environment secrets without printing their contents:

```bash
base64 < distribution.p12 | gh secret set IOS_DISTRIBUTION_P12_BASE64 --env ios-release --repo OWNER/REPO
base64 < profile.mobileprovision | gh secret set IOS_PROVISION_PROFILE_BASE64 --env ios-release --repo OWNER/REPO
base64 < widget.mobileprovision | gh secret set IOS_WIDGET_PROVISION_PROFILE_BASE64 --env ios-release --repo OWNER/REPO
gh secret set ASC_API_PRIVATE_KEY --env ios-release --repo OWNER/REPO < AuthKey_YOURKEYID.p8
```

The workflow checks required settings before installing dependencies. Signing secrets are passed
only to the preflight and signing steps. It validates the profile's Team ID, explicit App ID,
expiry, distribution type, and certificate fingerprint, installs credentials into a temporary
keychain, and removes credentials in the final cleanup step even when an earlier step fails.

## Build and upload

From Actions → **iOS release** → Run workflow, select the reviewed branch/commit, normally `main`:

- **Version:** three numeric components, such as `1.0.0`; match the App Store version you intend to ship.
- **Build number:** leave empty to use `github.run_number.github.run_attempt`. A rerun gets a new
  second component. An explicit override must be higher than any accepted build for that version;
  use Apple's numeric `CFBundleVersion` format (up to 4/2/2 digits).
- **Upload to TestFlight:** leave unchecked for the first signing test, or check to validate/upload
  after reviewing the release source and configuration.

The workflow overrides bundle ID/version/build through a generated Xcode configuration, and uses
the same bundle ID for the Capacitor config. That configuration sets `HOS_BUNDLE_ID`,
`HOS_APP_PROFILE`, and `HOS_WIDGET_PROFILE` rather than `PRODUCT_BUNDLE_IDENTIFIER`, because a
command-line configuration applies to every target: the project derives the app's and the widget
extension's bundle IDs and profiles from those values. The IPA check also requires the embedded
widget extension with the matching ID, version, and build. It preserves those numbers on export. It checks the
actual exported IPA metadata, bundled privacy manifest, and camera purpose text before saving the
IPA and debug symbols as a GitHub Actions artifact (retained for seven days). The signing files are
excluded from artifacts.

The current app uses no custom/nonexempt encryption; `ITSAppUsesNonExemptEncryption` is `false` in
the app Info.plist. Reassess this declaration if encryption features or SDKs are added. Capacitor
plugins provide their required-reason privacy manifests; confirm Apple's processed build has no
privacy-manifest or required-reason warnings. The upload uses `xcrun altool` with the team API key;
the key is installed in its standard `.appstoreconnect/private_keys` location and removed afterward.

This pipeline still needs its **first run with real Apple credentials** to validate signed export
and App Store Connect acceptance. It cannot be exercised fully on a Linux workspace. If signing
fails, verify the `.p12` password and private key, matching certificate/profile, expiration, and
accepted Apple agreements. If upload succeeds but processing fails, inspect the build's App Store
Connect errors; an upload command succeeding is not evidence that Apple accepted the build.

## Device and submission acceptance

Complete on a TestFlight iPhone, and on an iPad while the app targets both device families:

- First launch, onboarding, all tabs, and rotation respect safe areas and readable controls.
- In airplane mode, generate/start a workout, log/edit sets, read instructions and reports, finish
  the workout, relaunch, and confirm that saved history is retained.
- Enable rest alerts from the timer; lock/background the app and confirm alert timing. Denying
  permission keeps the timer usable; ending/cancelling rest removes its alert. Check haptics.
- Export CSV, full JSON backup, and a saved workout/program with Save to Files/share; reimport from
  Files and verify records. Check share-sheet cancellation and grouped-set backup fidelity.
- In Body → Photos, import an existing photo through the system picker, then use its "Take Photo"
  action on a device with a camera. Confirm the camera prompt explains local progress photos,
  save a photo, relaunch, and confirm it remains local. Denying camera access or cancelling the
  picker must leave existing photos intact and allow importing an existing image. The simulator
  has no camera; this acceptance check requires a physical device.
- Upgrade from a prior TestFlight build with existing data and confirm history survives. Validate
  confirmed local-data erasure and first-run onboarding afterward.
- Check large text/VoiceOver on onboarding, the active logger, timers, and Settings.

Before review, provide a public privacy-policy URL with operator identity/contact details, support
URL, current App Privacy and age-rating answers, export-compliance answers, and iPhone/iPad screenshots
for the device families App Store Connect requests. Use `APP_STORE_LISTING.md` as draft copy, and
recheck Apple's current field limits and screenshot requirements in App Store Connect. No account
or reviewer login is required. Supply review notes explaining the offline app and native rest alerts.

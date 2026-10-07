---
name: feature-build
description: Implement or polish user-visible HypertrophyOS features with its existing React, offline, and Capacitor architecture.
---

# Feature build

Use this skill to implement or polish a user-visible HypertrophyOS feature.

## Product shape

- HypertrophyOS is a free, open-source, local-first workout app built with React, TypeScript, Vite, Tailwind, and Dexie.
- The iOS App Store app wraps the same web build with Capacitor; this is not a React Native app.
- The web/PWA build must continue working. Put native-only behavior behind `isNativeApp()` and keep failures best-effort when the core workout flow can still work.
- The lifter's logged source data stays on-device. Cloud accounts, paid features, and exercise videos are out of scope unless the owner makes a deliberate design decision.

## Build loop

1. Review the feature's current screen and neighboring code before changing its shape.
2. Keep the common workout path fast, touchable at 375px, and usable offline.
3. Use the existing UI, DB operations, and engine boundaries. Keep business rules in pure helpers or DB operations instead of duplicating them in components.
4. Make loading, empty, failure, retry, and destructive-action states clear. Confirm irreversible removal of logged data.
5. Check that browser and Capacitor paths both remain valid when native APIs are involved.
6. Run only the validation authorized by active instructions. Review `git diff --check` and the final source diff before committing.

## Review focus

- Correctness and preservation of logged data.
- iPhone touch targets, safe areas, and keyboard behavior.
- Check user-facing explanations against the exact spec and implementation branches, including missing-history fallbacks, before describing calculations, generated values, or data use.
- For platform-specific interactions, verify that the target OS actually exposes the control or event you rely on; a web hint cannot create a native keyboard action. Confirm the full interaction on a simulator or device when browser inspection cannot prove it.
- Offline operation and backup/restore compatibility.
- Accessible labels, focus handling, and clear confirmation before destructive actions.
- Licensing and attribution for any new third-party content.

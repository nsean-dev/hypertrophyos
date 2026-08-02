# Security

HypertrophyOS is a local-first client application. It has no required account,
API, or server-side workout-data endpoint. Do not include personal workout
exports or backup files in a security report.

## Reporting

Once the repository is hosted on a platform with private vulnerability
reporting, use that channel for sensitive reports. Until then, report through
the maintainer's private project channel rather than publishing exploit details
in a public issue.

## Dependency audit notes

Run `npm --prefix app audit --audit-level=high` before publishing a release.
The PostCSS advisory affects versions through 8.5.17; use 8.5.18 or newer.
The current client-only router does not use the unstable RSC APIs described in
the React Router advisory, but the dependency should still be updated when the
patched npm release is available. Keep these checks in the release record:

- [PostCSS source-map path traversal advisory](https://github.com/advisories/GHSA-r28c-9q8g-f849)
- [React Router RSC CSRF advisory](https://github.com/advisories/GHSA-qwww-vcr4-c8h2)

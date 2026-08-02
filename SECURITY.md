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
The release dependency set currently pins PostCSS `8.5.25` and React Router
`8.3.0`; the final clean-install audit reports zero high-severity findings. The
client-only app does not use the unstable RSC APIs described in the React Router
advisory, but keeping the patched dependency is still part of release hygiene.
Keep these checks in the release record:

- [PostCSS source-map path traversal advisory](https://github.com/advisories/GHSA-r28c-9q8g-f849)
- [React Router RSC CSRF advisory](https://github.com/advisories/GHSA-qwww-vcr4-c8h2)

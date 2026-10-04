# Security

HypertrophyOS is a local-first client application. It has no required account,
API, or server-side workout-data endpoint. Do not include personal workout
exports or backup files in a security report.

## Reporting

Report vulnerabilities privately through GitHub's **Security → Report a
vulnerability** form for this repository. Do not publish exploit details in a
public issue.

## Dependency audit notes

Before publishing a release, audit the dependencies that ship to users:

```bash
npm --prefix app audit --omit=dev --audit-level=high
```

This reports zero vulnerabilities on current `main`. Since the Tailwind CSS 4
upgrade, a full `npm audit` that includes development tooling reports no high
findings; it shows moderate `uuid` advisories
([GHSA-w5hq-g745-h8pq](https://github.com/advisories/GHSA-w5hq-g745-h8pq))
reached only through `@capacitor/cli`'s Xcode project tooling, which runs at
build time on this repository's own files and is not shipped.

Earlier advisories, now patched, stay in the release record:

- [PostCSS source-map path traversal advisory](https://github.com/advisories/GHSA-r28c-9q8g-f849)
- [React Router RSC CSRF advisory](https://github.com/advisories/GHSA-qwww-vcr4-c8h2)
- [braces stack-exhaustion advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) (cleared by the Tailwind 4 upgrade)

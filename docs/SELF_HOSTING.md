# Self-Hosting HypertrophyOS

HypertrophyOS is currently a static, local-first web app. The practical self-hosted
iOS path is an installable PWA: host the built files over HTTPS, open the site in
Safari, then add it to the Home Screen.

This keeps the app free to use and self-hostable while preserving the current data
model: workout data stays in the browser's local IndexedDB unless the user imports,
exports CSV, or restores a full JSON backup.

## Build

```bash
npm --prefix app install
npm --prefix app run build
```

The static site is written to `app/dist/`.

Production builds copy an allowlisted set of app assets from `app/public/`.
Local-only workout exports and design artifacts can remain on disk for development
but are intentionally excluded from `dist/`.

### Public-build safety gate

`npm --prefix app run build` runs `check:public-build` after Vite finishes. The
check is offline and deterministic: it reads only `app/dist/**` and the expected
exercise-image paths in `app/src/data/exercises.json`; it does not fetch URLs,
resolve packages, or contact a hosting service.

The gate recursively inspects the deploy artifact and rejects source maps and
source-map references, filesystem/development paths, credential-shaped values,
private or development-only files, symbolic links, extra files, and unexpected
remote URLs or resource tags. The expected JPEG exercise assets are matched by
their exact dataset paths and are not text-scanned, so legitimate image bytes and
exercise names cannot trigger the text checks. The only runtime remote path
allowed by the gate is the documented pinned jsDelivr exercise-photo migration
path; browser/library diagnostic URLs and SVG namespace URLs are allowlisted as
non-fetch literals.

Keep this gate green before copying `app/dist/` to a public host. It complements,
but does not replace, the real-device launch checks below.

## Automatic Cloudflare Pages deploy

`.github/workflows/ci.yml` deploys every push to `main` that passes lint, tests,
and the public-build gate to the Cloudflare Pages project `hypertrophyos`
(`https://hypertrophyos.pages.dev`). It stays skipped until two repository
secrets exist (GitHub → Settings → Secrets and variables → Actions):

- `CLOUDFLARE_ACCOUNT_ID` — shown on the Cloudflare dashboard's Workers & Pages overview.
- `CLOUDFLARE_API_TOKEN` — a token created from the "Edit Cloudflare Workers"
  template, or a custom token with **Account → Cloudflare Pages → Edit**.

Cloudflare Pages honors `_redirects` and `_headers` from the build, so no extra
host configuration is needed.

## Local Preview

```bash
npm --prefix app run preview -- --host 127.0.0.1
```

Vite will print the local preview URL.

## Host Requirements

- Serve `app/dist/` as a static site.
- Use HTTPS for real devices. iOS install/offline behavior expects a secure origin.
- Configure a single-page-app fallback so every route serves `index.html`. The
  included `_redirects` file covers hosts such as Cloudflare Pages and Netlify;
  use the equivalent rule for Caddy, Nginx, GitHub Pages, or another host.
- Keep `sw.js` uncached or short-cached so offline updates roll out promptly. When a new
  worker is waiting, Settings exposes an explicit update action; activation reloads after
  the new worker takes control, reconciles removed shell entries, and does not clear
  IndexedDB or backups. Each production build uses a build-specific shell cache and
  precaches its generated `assets/` files, so a waiting worker cannot overwrite the
  shell used by the active worker before activation.
- The service worker returns a clear 503 response if a device goes offline before
  the app shell has ever been cached; it cannot make a first-ever offline visit
  work without a prior online load.
- Apply the same security headers as `app/public/_headers` if your host does not
  read `_headers` automatically.

Hosts that commonly work well: Caddy, Nginx, Cloudflare Pages, Netlify, static
object storage behind a CDN, or a small container serving the `dist` folder.

## Example Caddyfile

```caddyfile
hypertrophyos.example.com {
  root * /srv/hypertrophyos
  encode zstd gzip
  try_files {path} /index.html
  file_server

  header {
    Content-Security-Policy "default-src 'self'; img-src 'self' https://cdn.jsdelivr.net data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://cdn.jsdelivr.net; font-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    X-Frame-Options "DENY"
    X-Content-Type-Options "nosniff"
    Referrer-Policy "no-referrer"
  }

  header /sw.js Cache-Control "no-cache"
}
```

Copy the contents of `app/dist/` to `/srv/hypertrophyos`.

## Install On iOS

1. Open the hosted site in Safari.
2. Use Share.
3. Choose Add to Home Screen.
4. Launch HypertrophyOS from the new Home Screen icon.

The app shell and same-origin assets are cached for offline use. User workouts,
settings, plan configuration, and imported history are stored locally in IndexedDB.

## Real-device launch QA

Before calling a deployment public-ready, test the hosted HTTPS URL on iPhone
Safari first, then on Android Chrome when available:

1. Install the site to the Home Screen and launch it in standalone mode.
2. Complete onboarding, start a generated or manual workout, log a set, finish
   it, suspend/close the app, and reopen it.
3. Turn on airplane mode, reload, open the saved workout/history, and confirm
   that logging still works.
4. Export a full JSON backup, clear a test profile, and restore the backup.
5. Deploy a later build and confirm the service worker serves the new app without
   losing local data.

Record device/browser versions and any host-specific behavior alongside the
release. The automated build check cannot replace this device-level validation.

## Current Offline Limitations

- Exercise photos are included in the static build and precached by the
  production service worker. Exercise Detail and Library can still create
  optional runtime-cache copies, but the browser may evict those derived copies;
  validate install quota, updates, and eviction on target devices.
- There is no cloud sync yet. Export a full JSON backup before clearing browser
  data, moving devices, or changing self-hosted domains. CSV export remains useful
  for set-level analysis, but the JSON backup preserves more app state.
- Native iOS Health/Watch integrations require a future native wrapper or native
  app decision; they are not part of the self-hosted PWA path.

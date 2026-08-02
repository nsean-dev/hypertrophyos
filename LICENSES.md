# Licenses and attribution

This file records the third-party content that ships with or is referenced by
HypertrophyOS. The application source code is MIT-licensed; see `LICENSE`.

## Exercise dataset and images

- `exercises.json` and `app/src/data/exercises.json` are based primarily on
  [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db).
- The upstream dataset and its exercise images are released under the
  [Unlicense](https://unlicense.org/) / public-domain dedication.
- The current build requests exercise images from the matching jsDelivr CDN
  paths when a detail page is viewed. Exercise photos are not vendored into
  this repository, so the PWA remains honest about its online-first image
  limitation.
- If images are bundled in a future release, record the pinned upstream commit
  and refresh this notice before publishing.

## Font

The app bundles Fraunces through `@fontsource/fraunces`. The font is distributed
under the [SIL Open Font License 1.1](https://scripts.sil.org/OFL); the package's
`LICENSE` file contains the copyright and full license text.

## Application source

Original HypertrophyOS source code and documentation are released under the MIT
License in `LICENSE`.

# Licenses and attribution

This file records the third-party content that ships with or is referenced by
HypertrophyOS. The application source code is MIT-licensed; see `LICENSE`.

## Exercise dataset and images

- `exercises.json` and `app/src/data/exercises.json` are based primarily on
  [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db).
- The upstream dataset and its exercise images are released under the
  [Unlicense](https://unlicense.org/) / public-domain dedication.
- The bundled exercise images under `app/public/exercise-images/` are copied
  from upstream commit `b0eed061e1c832b3ed815fbaa4b45b3cdc14df49` and are
  served from the same-origin production build. The legacy jsDelivr path is
  retained only for transition cleanup of older runtime caches.

## Font

The app bundles Fraunces through `@fontsource/fraunces`. The font is distributed
under the [SIL Open Font License 1.1](https://scripts.sil.org/OFL); the package's
`LICENSE` file contains the copyright and full license text.

## Application source

Original HypertrophyOS source code and documentation are released under the MIT
License in `LICENSE`.

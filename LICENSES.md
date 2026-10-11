# Licenses and attribution

This file records the third-party content that ships with or is referenced by
HypertrophyOS. The application source code is MIT-licensed; see `LICENSE`.

## Exercise dataset and images

- `app/src/data/exercises.json` is based primarily on
  [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db),
  whose repository declares the [Unlicense](https://unlicense.org/) for its
  original work. That repository's license notice does not establish rights
  to every third-party asset it contains.
- The upstream exercise photos were **removed** from this repository
  (2026-10-03); none are bundled or distributed. Replacements must be
  AI-generated and individually reviewed under `docs/EXERCISE_IMAGES.md`.
- The pinned source [credits wrkout/exercises.json as its original
  dataset](https://github.com/yuhonas/free-exercise-db/blob/b0eed061e1c832b3ed815fbaa4b45b3cdc14df49/README.md),
  whose [image guide](https://github.com/wrkout/exercises.json/blob/master/CONTRIBUTING.md#exercise-images)
  says its photos were collected from the internet and not owned by the
  author. That is why they were removed.

## Font

The app bundles Fraunces through `@fontsource/fraunces`. The font is distributed
under the [SIL Open Font License 1.1](https://scripts.sil.org/OFL); the package's
`LICENSE` file contains the copyright and full license text.

## Runtime dependencies

Production builds bundle these npm packages, and the iOS app also ships the
native Capacitor code. Their full license texts (and Dexie's Apache-2.0 NOTICE)
are shipped with the app at `/third-party-notices.txt`. That file is regenerated
from `node_modules` before every build by
`app/scripts/generate-third-party-notices.mjs` (`npm run notices`), and the
public-build check fails if any production dependency is missing from it.

| Package | License |
|---|---|
| react, react-dom, react-router | MIT |
| @capacitor/core, ios, filesystem, haptics, local-notifications, share, splash-screen, status-bar | MIT |
| @capacitor-community/keep-awake | MIT |
| dexie, dexie-react-hooks | Apache-2.0 |
| @fontsource/fraunces | OFL-1.1 |

Development-only tooling (Vite, Vitest, Tailwind, oxlint, etc.) is not shipped
in the build.

## Application source

Original HypertrophyOS source code and documentation are released under the MIT
License in `LICENSE`.

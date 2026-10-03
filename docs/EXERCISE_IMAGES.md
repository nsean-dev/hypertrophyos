# Exercise images

**Status (2026-10-03):** the app ships **no** exercise photos. The 1,746 photos inherited from the
upstream dataset were removed from the repository because their copyright was never established
(the original source says they were collected from the internet). `EXERCISE_PHOTOS_AVAILABLE` in
`app/src/lib/exercisePhotos.ts` is `false`, so every screen shows the placeholder.

**Plan:** replace them with AI-generated images, each one checked by the owner before it is
committed. The image plumbing (paths in `exercises.json`, `ExerciseImage`, offline caching, the
service worker) is kept so reviewed images can drop in.

## Rules for each image

1. **Generate, don't copy.** Use a text prompt only. Never upload or reference an existing
   photo, a competitor's art, a real person, or a branded product as input.
2. **Use a tool whose terms let you use the output commercially.** Record which tool and plan.
   (AI output may not be copyrightable by you either; that is fine for avoiding infringement but
   means others could reuse the images.)
3. **Review every image by eye before committing**: correct exercise, safe and correct form
   (joint angles, grip, bar path), sensible anatomy (hands, feet, equipment), no text, logos,
   watermarks, or recognisable faces.
4. **Record it** in `app/src/data/exercise-image-provenance.json`:

   ```json
   { "images": [
     { "path": "Barbell_Squat/0.jpg", "source": "ai-generated", "tool": "<tool and plan>",
       "reviewedAt": "2026-10-04", "notes": "start position" }
   ] }
   ```

   `path` is relative to `app/public/exercise-images/` and matches the exercise's `images` entry
   in `exercises.json` (two per exercise: `0.jpg` start, `1.jpg` end).
5. Commit the image and its manifest entry together. `app/scripts/exercise-image-provenance.test.ts`
   fails CI if any committed image lacks a complete entry, or an entry has no file.

## Turning photos on

Start with the ~80 staple lifts (`lib/stapleExercises.ts`). When the reviewed set covers enough of
the library, set `EXERCISE_PHOTOS_AVAILABLE` to `true` (or to "has a reviewed image" per
exercise), update `check-public-build.mjs` to allow the reviewed files, and update `LICENSES.md`
and `ATTRIBUTION.md`. *(Not legal advice.)*

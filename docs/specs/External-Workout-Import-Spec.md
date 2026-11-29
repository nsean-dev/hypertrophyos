# Strong, StrongLifts, Hevy, Fitbod, and FitNotes workout CSV import

## Scope

Settings accepts completed-workout CSV exports from Strong, StrongLifts, Hevy, Fitbod, FitNotes iOS, and FitNotes Android in addition to the existing
HypertrophyOS CSV. The sources are detected by their column headers; an unknown file is rejected
before writing. Source files stay on the device. The user sees a preview and explicitly confirms
the additive import.

Strong users can export workout history from Settings → Export Data. StrongLifts users can choose
Settings → Export Data and share the CSV. Hevy users can export workouts
from Profile → Settings → Export & Import Data → Export Data. FitNotes iOS users can choose Export CSV
in Settings. FitNotes Android users can choose Settings → Backup/Export → Spreadsheet Export and save
the workout CSV. Fitbod users can choose Log → Settings → Export Workout Data. These are
workout-history exports, not routine or full-account backups. See
[StrongLifts' export instructions](https://support.stronglifts.com/article/131-export),
[a first-hand StrongLifts CSV converter](https://gist.github.com/erees1/13bd21795715dfdf83fb751f993ac07e),
[Hevy's export instructions](https://help.hevyapp.com/hc/en-us/articles/43708290987415-Exporting-Your-Data-from-Hevy),
[Hevy's Strong import guidance](https://help.hevyapp.com/hc/en-us/articles/35687878672663-Importing-Strong-Data-into-Hevy), and
[FitNotes iOS CSV format](https://www.getfitnotes.com/docs/migrate-from-other-apps.html),
[FitNotes Android export instructions](https://www.fitnotesapp.com/settings/), and
[a documented Android CSV layout](https://github.com/stoyanov-x/fitnotes-research),
[a Fitbod CSV sample](https://changemap.co/ntl/reflect/task/10488-support-fitbod-csv-import-date/), and
[a Fitbod export reader](https://github.com/rhnfzl/fitbod-report#input-data-format).

## Parsing and review

- Strong uses `Date`, `Workout Name`, `Exercise Name`, `Set Order`, and optional `Weight`, `Weight Unit`,
  `Reps`, `Distance`, `Distance Unit`, `Seconds`, `Duration`, `Notes`, and `RPE` fields. If a Strong
  `Weight` value has no unit on its row, the preview offers kg or lb, defaulting to kg. Explicit
  per-row units and labeled weight columns take precedence.
- StrongLifts uses `Date (yyyy/mm/dd)`, `Start Time (h:mm)`, `Workout Name`, `Duration (hours)`,
  `Exercise`, and numbered `Set N (KG)` or `Set N (LBS)` plus `Set N (Reps)` pairs. The local
  date and clock form the session start, and decimal hours set the end. Each completed positive-rep
  pair becomes a set; blank reps are unlogged planned sets and are ignored. Invalid rep or weight
  entries are skipped and counted, while other valid sets on the same exercise remain available.
  Header-labeled pounds convert to kg; an unlabeled positive weight is not guessed. Numbered pairs
  are read in order, including sets beyond five, up to 100 numbered sets. Separate same-day sessions keep
  their source title and time. This layout comes from a published converter and still needs a real
  StrongLifts export for final QA.
- Hevy uses `title`, `start_time`, `end_time`, `exercise_title`, `set_index`, `set_type`, and optional
  `weight_kg` or `weight_lbs`, `reps`, `distance_km` or `distance_miles`, `duration_seconds`,
  `exercise_notes`, and `rpe`. The unit is read from the column name.
- Fitbod uses `Date`, `Exercise`, `Reps`, `Weight(kg)`, `Duration(s)`, `Distance(m)`, `Incline`,
  `Resistance`, `isWarmup`, `Note`, and `multiplier`. The date includes a time and often a UTC
  offset. Weight and distance are already in kg and metres. The importer keeps the warm-up flag,
  note, incline, resistance, and positive load multiplier. Fitbod supplies no workout id or title,
  so sets form one “Fitbod Workout” per local calendar day without guessing session breaks.
  Reps, load, duration, distance, and multiplier are validated before import; malformed rows are
  counted in preview. A same-value set with a different multiplier, incline, or resistance is
  distinct for duplicate detection. Real-device exported files are still needed for final QA.
- FitNotes iOS uses `Date`, `Exercise`, `Category`, `Weight (kg)`, `Weight (lbs)`, `Reps`, `Distance`,
  `Distance Unit`, `Time`, `Notes`, and `Kind`. A date-only export becomes one workout per date at
  local noon, named “FitNotes Workout”; the CSV has no session title or time of day. Both weight
  columns are accepted when they agree after conversion. Set time reads `MM:SS` or `HH:MM:SS`;
  distance units include metres, centimetres, kilometres, inches, feet, yards, and miles.
- FitNotes Android uses `Date`, `Exercise`, `Category`, `Weight`, `Weight Unit`, `Reps`, `Distance`,
  `Distance Unit`, `Time`, and optional `Comment`. Each nonzero weight or distance needs its own
  recognized unit; an ambiguous row is skipped and counted in preview, never assumed to be kg.
  Weight units include kg, pounds, and stone (14 pounds); distance units share the iOS conversions.
  Its date-only sets form one workout per day, as with FitNotes iOS. `Comment` becomes a set note.
  This layout is based on published Android export research and still needs a real-device fixture.
- Source dates with an offset retain their instant. Source dates without one use the importing
  device's local time zone; date-only values use local noon. Multiple sessions on one day remain
  separate by start, end, and title. Export order determines exercise and set order.
- Reps, load, distance, duration, and calendar dates are validated. The preview counts malformed
  entries (a CSV row or an individual StrongLifts set) and names that cannot be matched automatically. For each unknown name, the user can search
  the local exercise library and explicitly select the same movement. The preview then counts those
  sets as ready to import. One selection applies to every occurrence of that source name in the file.
  Choices are temporary for this import and do not create aliases or change the library. Names left
  unmatched are skipped only after confirmation. Long unmatched-name lists show the first 50
  matching names with a search box so every name remains reachable. A user can also create a custom
  exercise with an exact matching name and preview the file again.
- `RPE` from 1 through 10 becomes `RIR = 10 - RPE`; Hevy `failure` also sets `hitFailure`.
  Hevy `warmup` and `dropset` map to the corresponding logged-set types. Strength load is stored
  in kilograms and distance in metres.
- Files are capped at 20 MB and 100,000 data rows. Preview does not mutate IndexedDB.

## Persistence and limits

The same transaction and duplicate guard used by HypertrophyOS CSV adds matched workouts, exercise
slots, and logged sets. An explicit match stores the selected library exercise id while preserving
the imported set values; a removed/stale target is rejected before writing. A repeated import with
the same choices skips matching existing sets, and an import failure rolls
back the entire write. Source records drive recovery, targets, strength, and history immediately;
the complete JSON backup includes them. Clear imported workouts removes all workouts marked as
imported, including older HypertrophyOS CSV imports.

CSV exports do not include saved routines or progress photos. Strong workout notes and Hevy workout
descriptions are not stored because `Workout` has no note field. FitNotes set notes are kept;
workout titles and start/end times are unavailable in its CSV. Superset metadata is not rebuilt
from these files. Unmatched exercises are never guessed into a muscle group because custom
exercises require an explicit primary group. Explicit matching does not alter Dexie or backup versions.

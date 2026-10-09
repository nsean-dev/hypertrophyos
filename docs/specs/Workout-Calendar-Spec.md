# Workout Calendar

## Source and date behavior

- The Log calendar is a derived view of saved workout history. A local calendar day is present when
  one or more workouts have a date on that day; the view creates no calendar records or cached
  counters.
- Month boundaries and day keys use local calendar dates. The month starts on Sunday, and empty
  leading and trailing cells keep dates under their matching weekday headings.
- A dot marks a day with a completed workout. Show total elapsed session time beside it only when
  every workout on that local day has valid start and completion timestamps. Sum those durations
  and round the visible total to the nearest minute, with a one-minute minimum for positive values.
  If any workout duration is unknown, keep the workout marker and omit the partial daily total.
- Recalculate today when local midnight passes and when the app returns to the foreground. If the
  user was viewing the previous current month as midnight passes into a new month, follow into the
  new month; keep an explicitly browsed month selected.
- Previous and next month controls update the visible month without changing workout records.

## Accessibility

- Expose the date layout as a static table, not an interactive grid. Weekday column headers retain
  their compact visual initials while exposing the full weekday names to assistive technology.
- Each date cell exposes its full localized weekday, month, day, and year. Add “Completed workout”
  when that day is marked, its total training time when available, and “Today” for the current local
  date. The visual workout marker and compact minute text are decorative to assistive technology;
  the cell label carries the full duration wording.
- Announce the displayed month when month navigation changes it. Keep the visible day number and
  compact visual layout intact. Previous and next month controls have at least a 44px square touch
  target on phones.

## Persistence and compatibility

This view derives from existing `Workout` dates and adds no database table, migration, backup field,
or new stored source of truth. Month navigation is view state only.

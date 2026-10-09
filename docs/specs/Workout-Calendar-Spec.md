# Workout Calendar

## Source and date behavior

- The Log calendar is a derived view of saved workout history. A local calendar day is present when
  one or more workouts have a date on that day; the view creates no calendar records or cached
  counters.
- Month boundaries and day keys use local calendar dates. The month starts on Sunday, and empty
  leading and trailing cells keep dates under their matching weekday headings.
- A dot marks a day with a completed workout. It communicates presence, not an exact count or
  duration; the workout list remains the source for those details.
- Previous and next month controls update the visible month without changing workout records.

## Accessibility

- Expose the date layout as a static table, not an interactive grid. Weekday column headers retain
  their compact visual initials while exposing the full weekday names to assistive technology.
- Each date cell exposes its full localized weekday, month, day, and year. Add “Completed workout”
  when that day is marked and “Today” for the current local date. The visual workout dot is
  decorative to assistive technology.
- Announce the displayed month when month navigation changes it. Keep the visible day number and
  compact visual layout intact.

## Persistence and compatibility

This view derives from existing `Workout` dates and adds no database table, migration, backup field,
or new stored source of truth. Month navigation is view state only.

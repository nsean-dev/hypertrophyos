import { CSV_HEADER, formatExportDate } from '../lib/csv'

const SAMPLE_ROWS = [
  { exercise: 'Barbell Bench Press - Medium Grip', reps: 8, weightKg: 60 },
  { exercise: 'Barbell Bench Press - Medium Grip', reps: 8, weightKg: 60 },
  { exercise: 'Barbell Squat', reps: 5, weightKg: 80 },
] as const

/** Build a small synthetic import so the demo never ships private workout history. */
export function buildSampleWorkoutCsv(loggedAt = Date.now()): string {
  const date = formatExportDate(loggedAt)
  const rows = SAMPLE_ROWS.map(({ exercise, reps, weightKg }) =>
    [date, exercise, reps, weightKg, 0, 0, 0, 0, 'false', '', 1, '', 'normal'].join(','),
  )
  return [CSV_HEADER, ...rows].join('\n')
}

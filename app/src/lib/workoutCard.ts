import { formatWeight } from './units'
import { plural } from './plural'
import type { WorkoutReportInput } from './workoutReport'

const CARD_WIDTH = 1080
const CARD_HEIGHT = 1350
const MAX_EXERCISES = 8
const MAX_TEXT_LENGTH = 44

function finitePositive(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}

export const WORKOUT_CARD_DIMENSIONS = {
  width: CARD_WIDTH,
  height: CARD_HEIGHT,
} as const

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function clipped(value: string, maxLength = MAX_TEXT_LENGTH): string {
  const text = value.trim()
  return text.length <= maxLength ? text : `${text.slice(0, Math.max(0, maxLength - 1))}…`
}

function textLine(
  value: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  weight = 400,
): string {
  return `<text x="${x}" y="${y}" fill="${fill}" font-family="Arial, sans-serif" font-size="${size}" font-weight="${weight}">${escapeXml(value)}</text>`
}

function exerciseSummary(
  exercise: WorkoutReportInput['exercises'][number],
  units: WorkoutReportInput['units'],
): string {
  const loggedSets = exercise.sets.filter((set) => !set.isWarmup && set.setType !== 'warmup')
  const isTimed = (set: typeof loggedSets[number]) =>
    set.setType === 'timed' || finitePositive(set.durationS) != null ||
    (set.reps == null && set.weightKg == null)
  const timedSetCount = loggedSets.filter(isTimed).length
  const workingSets = loggedSets.filter((set) => !isTimed(set) && finitePositive(set.reps) != null)
  if (loggedSets.length === 0) return 'No working sets recorded'
  if (timedSetCount === loggedSets.length) {
    return `${timedSetCount} timed ${timedSetCount === 1 ? 'entry' : 'entries'}`
  }
  const topWeightKg = workingSets.reduce(
    (max, set) => Math.max(max, finitePositive(set.weightKg) ?? 0),
    0,
  )
  const topWeight = topWeightKg > 0 ? ` · top ${formatWeight(topWeightKg, units, 1)}` : ''
  const timed = timedSetCount > 0 ? ` · ${timedSetCount} timed` : ''
  return `${workingSets.length} ${workingSets.length === 1 ? 'working set' : 'working sets'}${topWeight}${timed}`
}

/** Build a bounded, self-contained SVG card from derived workout-report values. */
export function buildWorkoutCardSvg(input: WorkoutReportInput): string {
  const completedExerciseCount =
    typeof input.completedExerciseCount === 'number' &&
    Number.isFinite(input.completedExerciseCount) &&
    input.completedExerciseCount >= 0
      ? Math.min(input.exercises.length, Math.round(input.completedExerciseCount))
      : input.exercises.length
  const volumeKg =
    typeof input.volumeKg === 'number' && Number.isFinite(input.volumeKg) && input.volumeKg >= 0
      ? input.volumeKg
      : 0
  const durationMin = finitePositive(input.durationMin)
  const calories = finitePositive(input.calories)
  const metricLines = [
    plural(completedExerciseCount, 'exercise'),
    formatWeight(volumeKg, input.units, 0),
    ...(durationMin != null ? [`${Math.round(durationMin)} min`] : []),
    ...(calories != null ? [`${Math.round(calories)} kcal`] : []),
  ]
  const visibleExercises = input.exercises.slice(0, MAX_EXERCISES)
  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" role="img" aria-label="Workout report card">`,
    `<rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" rx="48" fill="#111827"/>`,
    textLine('HYPERTROPHYOS · WORKOUT CARD', 72, 96, 24, '#9ca3af', 700),
    textLine(clipped(input.workoutName, 34) || 'Workout', 72, 180, 58, '#f9fafb', 700),
    textLine(clipped(input.completedLabel, 54), 72, 228, 24, '#9ca3af'),
    `<rect x="60" y="278" width="960" height="132" rx="24" fill="#1f2937"/>`,
  ]

  const metricWidth = 900 / Math.max(1, metricLines.length)
  metricLines.forEach((metric, index) => {
    const x = 90 + metricWidth * index
    lines.push(textLine(metric, x, 355, 26, '#fbbf24', 700))
  })

  lines.push(textLine('SESSION', 72, 490, 22, '#9ca3af', 700))
  visibleExercises.forEach((exercise, index) => {
    const y = 555 + index * 78
    lines.push(textLine(`${index + 1}.`, 72, y, 25, '#fbbf24', 700))
    lines.push(textLine(clipped(exercise.name), 126, y, 28, '#f9fafb', 700))
    lines.push(textLine(exerciseSummary(exercise, input.units), 126, y + 34, 21, '#9ca3af'))
  })

  if (input.exercises.length > MAX_EXERCISES) {
    lines.push(textLine(`+ ${input.exercises.length - MAX_EXERCISES} more exercises`, 126, 555 + MAX_EXERCISES * 78, 21, '#9ca3af'))
  }

  lines.push(
    textLine('Logged locally · derived from your workout report', 72, CARD_HEIGHT - 58, 20, '#6b7280'),
    '</svg>',
  )
  return lines.join('')
}

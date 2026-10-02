import { updatePlanConfig } from '../../db/db'
import { EXERCISES,getExercise } from '../../db/content'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { isStapleExercise } from '../../lib/stapleExercises'
import { surface } from '../../ui/errors'
import { displayToKg,kgToDisplay } from '../../lib/units'
import type {
PlanConfig,Program,ProgramStatus,Units
} from '../../types'


export const save = (patch: Partial<PlanConfig>) => surface(
  updatePlanConfig(patch),
  'Could not save plan',
  () => updatePlanConfig(patch),
)
export const DAY_OPTIONS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
]
const STRENGTH_FOCUS_CATEGORIES = new Set([
  'strength',
  'powerlifting',
  'olympic weightlifting',
  'strongman',
])
export function listFocusExerciseOptions() {
  return EXERCISES
    .filter((exercise) => STRENGTH_FOCUS_CATEGORIES.has(exercise.category))
    .sort(staplesFirstThenName)
}

/**
 * Staple lifts first so short lists (and each search) lead with leg press or bench press rather
 * than whatever sorts first alphabetically; then A-Z.
 */
function staplesFirstThenName(a: { id: string; name: string }, b: { id: string; name: string }): number {
  return Number(isStapleExercise(b.id)) - Number(isStapleExercise(a.id)) || a.name.localeCompare(b.name)
}

export function listMachineExerciseOptions() {
  return EXERCISES
    .filter((exercise) => exercise.equipment === 'machine')
    .sort(staplesFirstThenName)
}
export const MAX_VISIBLE_FOCUS_EXERCISES = 40
export const MAX_VISIBLE_PROGRAM_EXERCISES = 40
export type ProgramReplacementScope = 'program' | 'current_cycle'

export function parseWeightList(text: string): number[] {
  const values = text
    .split(/[,\s]+/)
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item) && item > 0 && item <= 1000)
    .map((item) => Math.round(item * 1000) / 1000)
  return [...new Set(values)].sort((a, b) => a - b)
}

export function unitWord(units: Units): 'kilograms' | 'pounds' {
  return units === 'kg' ? 'kilograms' : 'pounds'
}

/**
 * A stored kg load as the lifter types and reads it. kg keeps its full 3-decimal storage precision so
 * an untouched field saves back unchanged; lb rounds to hundredths, which turns a stored conversion
 * like 20.412 kg back into 45.
 */
export function kgForEditing(kg: number, units: Units): number {
  const scale = units === 'kg' ? 1000 : 100
  return Math.round(kgToDisplay(kg, units) * scale) / scale
}

/** A typed load in the lifter's unit, as stored: kg rounded to the 3 decimals the plan clamps keep. */
export function storedKgFromTyped(value: number, units: Units): number {
  return Math.round(displayToKg(value, units) * 1000) / 1000
}

/** Parse a typed load list in the lifter's unit into ascending, de-duplicated stored kg. */
export function parseWeightListToKg(text: string, units: Units): number[] {
  const kg = parseWeightList(text).map((value) => storedKgFromTyped(value, units))
  return [...new Set(kg)].sort((a, b) => a - b)
}

export function parsePlateList(text: string): number[] {
  return parseWeightList(text).sort((a, b) => b - a)
}

export function programStatusLabel(status: ProgramStatus): string {
  switch (status) {
    case 'active':
      return 'Active'
    case 'completed':
      return 'Completed'
    case 'archived':
      return 'Archived'
    case 'library':
      return 'Library'
  }
}

export function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function programEmphasisSummary(program: Program): string | null {
  const focusExercises = (program.focusExerciseIds ?? [])
    .map((id) => getExercise(id)?.name ?? id)
    .filter((name): name is string => name != null)
  const focus = (program.focusMuscleTargets ?? [])
    .map((target) => {
      const name = MUSCLE_GROUPS.find((muscle) => muscle.id === target.muscleGroupId)?.name
      return name ? `${name} ${target.points}` : null
    })
    .filter((name): name is string => name != null)
  const deprioritized = (program.deprioritizedMuscleGroupIds ?? [])
    .map((id) => MUSCLE_GROUPS.find((muscle) => muscle.id === id)?.name ?? null)
    .filter((name): name is string => name != null)
  const parts: string[] = []
  if (focusExercises.length > 0) parts.push(`Focus lifts: ${focusExercises.join(', ')}`)
  if (focus.length > 0) parts.push(`Focus: ${focus.join(', ')}`)
  if (deprioritized.length > 0) parts.push(`Lower priority: ${deprioritized.join(', ')}`)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function safeFileNamePart(name: string): string {
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return safe || 'program'
}

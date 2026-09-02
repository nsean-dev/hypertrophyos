import bundledLimitationTags from '../data/exerciseLimitations.json'
import type { Exercise, LimitationTag } from '../types'
import { exerciseMatchesLimitationText, LIMITATION_TAGS } from './limitationMatcher.mjs'

export interface LimitationOption {
  value: LimitationTag
  label: string
  detail: string
}

export const LIMITATION_OPTIONS: readonly LimitationOption[] = [
  {
    value: 'avoid_overhead',
    label: 'Overhead work',
    detail: 'Presses, jerks, snatches, and explicitly overhead movements',
  },
  {
    value: 'avoid_horizontal_press',
    label: 'Horizontal pressing',
    detail: 'Bench/chest/floor presses, push-ups, dips, and flyes',
  },
  {
    value: 'avoid_knee_dominant',
    label: 'Knee-dominant work',
    detail: 'Squats, lunges, leg presses/extensions, and step-ups',
  },
  {
    value: 'avoid_hip_hinge',
    label: 'Hip hinging',
    detail: 'Deadlifts, swings, hip thrusts/bridges, and back extensions',
  },
  {
    value: 'avoid_spinal_flexion_rotation',
    label: 'Spinal flexion / rotation',
    detail: 'Crunches, sit-ups, rollouts, twists, and side bends',
  },
  {
    value: 'avoid_impact',
    label: 'High impact',
    detail: 'Plyometrics and explicitly named jumps, hops, sprints, or running',
  },
]

const KNOWN_TAGS = new Set(LIMITATION_TAGS)
const BUNDLED_LIMITATION_TAGS = bundledLimitationTags as Partial<
  Record<string, readonly LimitationTag[]>
>

/** Normalize user/backup input to the known, documented order of limitation tags. */
export function normalizeLimitationTags(value: unknown): LimitationTag[] {
  const selected = new Set(
    Array.isArray(value)
      ? value.filter(
        (item): item is LimitationTag =>
          typeof item === 'string' && KNOWN_TAGS.has(item as LimitationTag),
      )
      : [],
  )
  return LIMITATION_OPTIONS.filter((option) => selected.has(option.value)).map(
    (option) => option.value,
  )
}

/** Return true only when the exercise has an explicit marker for the selected movement family. */
export function exerciseMatchesLimitation(exercise: Exercise, tag: LimitationTag): boolean {
  /*
   * Bundled instructions load on demand, but recommendation safety must not depend on whether a
   * detail screen happened to load first. The split script classifies every positive bundled row
   * from the full source catalog with this same matcher. Custom content remains live and uses its
   * in-memory name/instructions directly.
   */
  const bundledTags = exercise.isCustom ? undefined : BUNDLED_LIMITATION_TAGS[exercise.id]
  return bundledTags == null
    ? exerciseMatchesLimitationText(exercise, tag)
    : bundledTags.includes(tag)
}

export function exerciseMatchesAnyLimitation(
  exercise: Exercise,
  tags: readonly LimitationTag[],
): boolean {
  return tags.some((tag) => exerciseMatchesLimitation(exercise, tag))
}

export function limitationLabel(tag: LimitationTag): string {
  return LIMITATION_OPTIONS.find((option) => option.value === tag)?.label ?? tag
}

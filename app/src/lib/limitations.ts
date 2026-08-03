import type { Exercise, LimitationTag } from '../types'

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

const KNOWN_TAGS = new Set(LIMITATION_OPTIONS.map((option) => option.value))

const OVERHEAD_MARKERS = /\b(overhead|above(?: the)? head|military press(?:es)?|shoulder press(?:es)?|push press(?:es)?|jerks?|snatches?|handstand push|behind(?: |-)?the neck)\b/i
const HORIZONTAL_PRESS_MARKERS = /\b(bench press(?:es)?|chest press(?:es)?|floor press(?:es)?|push[- ]?ups?|dips?|fly(?:e|es)?|pec deck|squeeze press(?:es)?)\b/i
const KNEE_DOMINANT_MARKERS = /\b(squats?|lunges?|split squats?|leg press(?:es)?|leg extensions?|step[- ]?ups?|wall sits?|sissy squats?)\b/i
const HIP_HINGE_MARKERS = /\b(deadlifts?|romanian|stiff[- ]?leg(?:ged)?|good mornings?|hip thrusts?|glute bridges?|back extensions?|swings?|pull[- ]?throughs?|clean pulls?|snatch pulls?|hip hinge)\b/i
const SPINAL_MARKERS = /\b(crunch(?:es)?|sit[- ]?ups?|rollouts?|jackknifes?|knee raises?|leg raises?|wood chops?|russian twists?|side bends?|torso rotations?|spinal flexion)\b/i
const IMPACT_MARKERS = /\b(jumps?|hops?|bounds?|sprints?|runs?|running|jogs?|burpees?|skaters?|skips?)\b/i

function exerciseText(exercise: Exercise): string {
  return `${exercise.name} ${exercise.instructions.join(' ')}`
}

/** Normalize user/backup input to the known, documented order of limitation tags. */
export function normalizeLimitationTags(value: unknown): LimitationTag[] {
  const selected = new Set(
    Array.isArray(value)
      ? value.filter((item): item is LimitationTag => typeof item === 'string' && KNOWN_TAGS.has(item as LimitationTag))
      : [],
  )
  return LIMITATION_OPTIONS.filter((option) => selected.has(option.value)).map((option) => option.value)
}

/** Return true only when the exercise has an explicit marker for the selected movement family. */
export function exerciseMatchesLimitation(exercise: Exercise, tag: LimitationTag): boolean {
  const text = exerciseText(exercise)
  switch (tag) {
    case 'avoid_overhead':
      return OVERHEAD_MARKERS.test(text)
    case 'avoid_horizontal_press':
      return HORIZONTAL_PRESS_MARKERS.test(text)
    case 'avoid_knee_dominant':
      return KNEE_DOMINANT_MARKERS.test(text)
    case 'avoid_hip_hinge':
      return HIP_HINGE_MARKERS.test(text)
    case 'avoid_spinal_flexion_rotation':
      return SPINAL_MARKERS.test(text)
    case 'avoid_impact':
      return exercise.category.toLowerCase() === 'plyometrics' || IMPACT_MARKERS.test(text)
  }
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

import type { TrainingSplit } from '../types'

export interface TrainingSplitOption {
  readonly value: TrainingSplit
  readonly label: string
  readonly description: string
  readonly tradeoff: string
}

const TRAINING_SPLIT_OPTIONS_BY_VALUE = Object.freeze({
  full_body: {
    value: 'full_body',
    label: 'Full Body',
    description: 'Touches the major regions in every session.',
    tradeoff: 'Spreads work across the body, so each muscle gets fewer focused sets per workout.',
  },
  upper_lower: {
    value: 'upper_lower',
    label: 'Upper / Lower',
    description: 'Alternates upper-body and lower-body emphasis.',
    tradeoff: 'Gives each region more focused sessions, but repeats each region less often at lower frequencies.',
  },
  push_pull_legs: {
    value: 'push_pull_legs',
    label: 'Push / Pull / Legs',
    description: 'Cycles pressing, pulling, and leg emphasis.',
    tradeoff: 'Creates the narrowest sessions, but each emphasis returns less often when training fewer than three days per week.',
  },
  push_pull_hinge_squat: {
    value: 'push_pull_hinge_squat',
    label: 'Push / Pull / Hinge / Squat',
    description: 'Splits leg work into a hip-hinge day and a squat day.',
    tradeoff: 'Gives legs two focused days, so it fits four or more workouts per week; fewer leaves some days out each week.',
  },
  push_pull_legs_upper_lower: {
    value: 'push_pull_legs_upper_lower',
    label: 'Push / Pull / Legs / Upper / Lower',
    description: 'A five-day rotation: push, pull, legs, then an upper and a lower day.',
    tradeoff: 'Hits each region about twice a week at five workouts; with fewer, the rotation spills into the next week.',
  },
} satisfies Record<TrainingSplit, TrainingSplitOption>)

/** Shared user-facing explanations for the split patterns supported by the generator. */
export const TRAINING_SPLIT_OPTIONS: readonly TrainingSplitOption[] = Object.freeze(
  Object.values(TRAINING_SPLIT_OPTIONS_BY_VALUE).map((option) => Object.freeze(option)),
)

export function trainingSplitOption(split: TrainingSplit): TrainingSplitOption {
  return TRAINING_SPLIT_OPTIONS.find((option) => option.value === split) ?? TRAINING_SPLIT_OPTIONS[0]
}

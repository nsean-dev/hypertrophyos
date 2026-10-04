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
} satisfies Record<TrainingSplit, TrainingSplitOption>)

/** Shared user-facing explanations for the split patterns supported by the generator. */
export const TRAINING_SPLIT_OPTIONS: readonly TrainingSplitOption[] = Object.freeze(
  Object.values(TRAINING_SPLIT_OPTIONS_BY_VALUE).map((option) => Object.freeze(option)),
)

export function trainingSplitOption(split: TrainingSplit): TrainingSplitOption {
  return TRAINING_SPLIT_OPTIONS.find((option) => option.value === split) ?? TRAINING_SPLIT_OPTIONS[0]
}

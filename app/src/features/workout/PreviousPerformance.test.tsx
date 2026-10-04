// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import PreviousPerformance from './PreviousPerformance'
import type { PreviousExercisePerformance } from '../../lib/previousPerformance'
import type { ExerciseSet } from '../../types'

afterEach(() => cleanup())

const FIXED_DATE = new Date(2026, 7, 8, 16, 30)

const makeSet = (overrides: Partial<ExerciseSet> = {}): ExerciseSet => ({
  id: 'previous-set',
  workoutExerciseId: 'previous-workout-exercise',
  setIndex: 0,
  reps: 10,
  weightKg: 80,
  durationS: null,
  distanceM: null,
  incline: null,
  resistance: null,
  isWarmup: false,
  note: null,
  multiplier: 1,
  partialReps: null,
  rir: 2,
  hitFailure: false,
  loggedAt: FIXED_DATE.getTime(),
  ...overrides,
})

const PERFORMANCE: PreviousExercisePerformance = {
  workoutId: 'previous-workout',
  workoutName: 'Previous Push',
  date: FIXED_DATE.getTime(),
  sets: [
    makeSet({ id: 'warmup-set', setIndex: 0, reps: 5, weightKg: 40, isWarmup: true, rir: null }),
    makeSet({
      id: 'working-set-one',
      setIndex: 1,
      reps: 8,
      weightKg: 80,
      partialReps: 2,
      multiplier: 2,
      rir: null,
    }),
    makeSet({ id: 'working-set-two', setIndex: 2, reps: 10, weightKg: 100, rir: 2 }),
  ],
}

const rowForText = (text: string): HTMLElement => {
  const cell = screen.getByText(text)
  const row = cell.parentElement
  if (!row) throw new Error(`Expected ${text} to be inside a row`)
  return row
}

describe('PreviousPerformance', () => {
  it('renders no section for null performance', () => {
    render(<PreviousPerformance performance={null} units="kg" />)

    expect(screen.queryByRole('region', { name: 'Previous workout performance' })).not.toBeInTheDocument()
  })

  it('renders no section for undefined performance', () => {
    render(<PreviousPerformance performance={undefined} units="kg" />)

    expect(screen.queryByRole('region', { name: 'Previous workout performance' })).not.toBeInTheDocument()
  })

  it('renders no section when the prior performance has no sets', () => {
    render(<PreviousPerformance performance={{ ...PERFORMANCE, sets: [] }} units="kg" />)

    expect(screen.queryByRole('region', { name: 'Previous workout performance' })).not.toBeInTheDocument()
  })

  it('renders the workout heading, fixed local date, set labels, partial reps, RIR fallback, and effective load', () => {
    render(<PreviousPerformance performance={PERFORMANCE} units="kg" />)

    const region = screen.getByRole('region', { name: 'Previous workout performance' })
    expect(within(region).getByText('Last workout')).toBeVisible()
    expect(region).toHaveTextContent(PERFORMANCE.workoutName)
    expect(region).toHaveTextContent(FIXED_DATE.toLocaleDateString())
    expect(within(region).getByText('Weight (kg)')).toBeVisible()

    const warmupRow = rowForText('W')
    expect(within(warmupRow).getByText('5')).toBeVisible()
    expect(within(warmupRow).getByText('40 kg')).toBeVisible()
    expect(within(warmupRow).getByText('—')).toBeVisible()
    expect(within(warmupRow).getByText('0')).toBeVisible()
    expect(within(warmupRow).getByTitle('0 kg-reps')).toHaveTextContent('0')

    const workingRowOne = rowForText('8 +2 partial')
    expect(within(workingRowOne).getByText('1')).toBeVisible()
    expect(within(workingRowOne).getByText('80 kg')).toBeVisible()
    expect(within(workingRowOne).getByText('—')).toBeVisible()
    expect(within(workingRowOne).getByText('1440')).toBeVisible()
    expect(within(workingRowOne).getByTitle('1440 kg-reps')).toHaveTextContent('1440')

    const workingRowTwo = rowForText('10')
    expect(within(workingRowTwo).getAllByText('2')).toHaveLength(2)
    expect(within(workingRowTwo).getByText('100 kg')).toBeVisible()
    expect(within(workingRowTwo).getByText('1000')).toBeVisible()
  })

  it.each([
    { units: 'kg' as const, expectedWeight: '80 kg' },
    { units: 'lb' as const, expectedWeight: '176.4 lb' },
  ])('formats the stored kg load for $units without mutating the source set', ({ units, expectedWeight }) => {
    render(<PreviousPerformance performance={PERFORMANCE} units={units} />)

    const region = screen.getByRole('region', { name: 'Previous workout performance' })
    expect(within(region).getByText(`Weight (${units})`)).toBeVisible()
    expect(within(rowForText('8 +2 partial')).getByText(expectedWeight)).toBeVisible()
    expect(within(rowForText('8 +2 partial')).getByText('1440')).toBeVisible()
    expect(PERFORMANCE.sets[1]?.weightKg).toBe(80)
  })
})

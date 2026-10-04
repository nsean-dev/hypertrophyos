// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import type { MuscleRecoveryState } from '../../types'
import { RecoveryStatusWidget } from './RecoveryStatusWidget'

const mocks = vi.hoisted(() => ({
  useRecovery: vi.fn(),
}))

vi.mock('../hooks', () => ({
  useRecovery: mocks.useRecovery,
}))

const muscleId = (name: string) => MUSCLE_GROUPS.find((group) => group.name === name)!.id

function recoveryState(muscleGroupId: number, recoveredPct: number): MuscleRecoveryState {
  return {
    muscleGroupId,
    fatigue: 1 - recoveredPct / 100,
    recoveredPct,
    lastTrainedAt: null,
  }
}

const recoveryFixture: MuscleRecoveryState[] = [
  recoveryState(muscleId('Chest'), 40),
  recoveryState(muscleId('Shoulders'), 60),
  recoveryState(muscleId('Triceps'), 80),
  recoveryState(muscleId('Upper Back'), 90),
  recoveryState(muscleId('Lower Back'), 70),
  recoveryState(muscleId('Traps'), 50),
  recoveryState(muscleId('Biceps'), 65),
]

describe('RecoveryStatusWidget', () => {
  beforeEach(() => {
    mocks.useRecovery.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows loading state only while recovery data is unresolved', () => {
    mocks.useRecovery.mockReturnValue(undefined)
    render(<RecoveryStatusWidget />)

    expect(screen.getByRole('status', { name: 'Loading recovery status' })).toBeVisible()
    expect(screen.queryByText('65%')).toBeNull()
  })

  it('explains the resolved empty state instead of loading forever', () => {
    mocks.useRecovery.mockReturnValue([])
    render(<RecoveryStatusWidget />)

    expect(screen.getByText('No recovery history yet')).toBeVisible()
    expect(screen.getByText(/Log a working set to start tracking fatigue/)).toBeVisible()
    expect(screen.queryByRole('status', { name: 'Loading recovery status' })).toBeNull()
  })

  it('renders the overall, most-fatigued, and most-recovered summaries with recovery colors', () => {
    mocks.useRecovery.mockReturnValue(recoveryFixture)

    render(<RecoveryStatusWidget />)

    const card = screen.getByText('Recovery status').closest('.rounded-card')!
    const overall = card.querySelector('span.font-display')!
    expect(overall).toHaveTextContent('65%')
    expect(overall).toHaveClass('text-warning')

    expect(screen.getByText('Chest 40%', { exact: true })).toBeVisible()
    expect(screen.getByText('Chest 40%', { exact: true }).previousElementSibling).toHaveClass('bg-danger')

    expect(screen.getByText('Upper Back 90%', { exact: true })).toBeVisible()
    expect(screen.getByText('Upper Back 90%', { exact: true }).previousElementSibling).toHaveClass('bg-success')
  })

  // First-run regression: with no logged training every muscle sits at 100%, so the most-fatigued
  // and most-recovered lookups resolve to the SAME muscle and the card used to print that muscle
  // twice — presenting it as simultaneously the most fatigued and the most recovered. That is the
  // first thing a new user sees on the home screen.
  it('shows a single honest summary instead of the same muscle twice when nothing is fatigued', () => {
    mocks.useRecovery.mockReturnValue(MUSCLE_GROUPS.slice(0, 7).map((group) => recoveryState(group.id, 100)))

    render(<RecoveryStatusWidget />)

    expect(screen.getByText('All muscles fresh', { exact: true })).toBeVisible()

    // The duplicated rows were the defect: no muscle may appear as a summary line at all here.
    for (const group of MUSCLE_GROUPS.slice(0, 7)) {
      expect(screen.queryByText(`${group.name} 100%`, { exact: true })).toBeNull()
    }
  })

  it('reports the shared level when every muscle is equally fatigued', () => {
    mocks.useRecovery.mockReturnValue(MUSCLE_GROUPS.slice(0, 7).map((group) => recoveryState(group.id, 55)))

    render(<RecoveryStatusWidget />)

    expect(screen.getByText('Every muscle around 55%', { exact: true })).toBeVisible()
    expect(screen.queryByText('All muscles fresh')).toBeNull()
  })

  it('renders complete muscle names, values, and accessible bars', () => {
    mocks.useRecovery.mockReturnValue(recoveryFixture)

    render(<RecoveryStatusWidget />)

    for (const muscle of MUSCLE_GROUPS.slice(0, 7)) {
      const label = screen.getByText(muscle.name, { exact: true })
      expect(label).toBeVisible()
      expect(label.textContent?.trim()).not.toBe('')
      expect(screen.queryByText(String(muscle.id), { exact: true })).toBeNull()

      const meter = screen.getByRole('meter', { name: `${muscle.name} recovery` })
      expect(meter).toHaveAttribute('aria-valuenow', String(recoveryFixture.find((row) => row.muscleGroupId === muscle.id)?.recoveredPct))
      const bar = meter.querySelector('div')
      expect(bar).toHaveClass(
        muscle.id === muscleId('Chest') || muscle.id === muscleId('Traps')
          ? 'bg-danger'
          : muscle.id === muscleId('Shoulders') || muscle.id === muscleId('Lower Back') || muscle.id === muscleId('Biceps')
            ? 'bg-warning'
            : 'bg-success',
      )
    }
  })
})

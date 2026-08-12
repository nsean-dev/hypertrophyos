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

  it('shows loading state while recovery data is unresolved or empty', () => {
    for (const value of [undefined, []]) {
      mocks.useRecovery.mockReturnValue(value)
      const { unmount } = render(<RecoveryStatusWidget />)

      expect(screen.getByText('Loading recovery data...')).toBeVisible()
      expect(screen.queryByText('65%')).toBeNull()

      unmount()
    }
  })

  it('renders the overall, most-fatigued, and most-recovered summaries with recovery colors', () => {
    mocks.useRecovery.mockReturnValue(recoveryFixture)

    render(<RecoveryStatusWidget />)

    const card = screen.getByText('Recovery Status').closest('.rounded-card')!
    const overall = card.querySelector('span.font-display')!
    expect(overall).toHaveTextContent('65%')
    expect(overall).toHaveClass('text-amber-500')

    expect(screen.getByText('Chest 40%', { exact: true })).toBeVisible()
    expect(screen.getByText('Chest 40%', { exact: true }).previousElementSibling).toHaveClass('bg-rose-500')

    expect(screen.getByText('Upper Back 90%', { exact: true })).toBeVisible()
    expect(screen.getByText('Upper Back 90%', { exact: true }).previousElementSibling).toHaveClass('bg-emerald-500')
  })

  it('renders canonical names and colored bars for every visible chart column', () => {
    mocks.useRecovery.mockReturnValue(recoveryFixture)

    render(<RecoveryStatusWidget />)

    for (const muscle of MUSCLE_GROUPS.slice(0, 7)) {
      const label = screen.getByText(muscle.name, { exact: true })
      expect(label).toBeVisible()
      expect(label.textContent?.trim()).not.toBe('')
      expect(screen.queryByText(String(muscle.id), { exact: true })).toBeNull()

      const bar = label.nextElementSibling?.querySelector('div')
      expect(bar).toHaveClass(
        muscle.id === muscleId('Chest') || muscle.id === muscleId('Traps')
          ? 'bg-rose-500'
          : muscle.id === muscleId('Shoulders') || muscle.id === muscleId('Lower Back') || muscle.id === muscleId('Biceps')
            ? 'bg-amber-500'
            : 'bg-emerald-500',
      )
    }
  })
})

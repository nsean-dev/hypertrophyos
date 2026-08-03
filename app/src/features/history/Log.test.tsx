// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Settings } from '../../types'
import { localDateInputToMs } from '../../lib/date'
import Log from './Log'

const mocks = vi.hoisted(() => ({
  createPastWorkout: vi.fn(),
  navigate: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => mocks.navigate,
}))

vi.mock('../../db/db', () => ({ db: {} }))

vi.mock('../../db/content', () => ({
  getExercise: vi.fn(),
}))

vi.mock('../../db/operations', () => ({
  createPastWorkout: mocks.createPastWorkout,
}))

vi.mock('../../ui/errors', () => ({
  reportError: vi.fn(),
}))

vi.mock('../../ui/hooks', () => ({
  useSettings: () => ({
    id: 'singleton',
    units: 'kg',
    defaultRestSeconds: 90,
    bodyweightKg: 80,
    onboardingCompletedAt: null,
  } satisfies Settings),
  useAchievements: () => undefined,
}))

vi.mock('./Calendar', () => ({
  default: () => null,
}))

const summary = {
  id: 'w-existing',
  name: 'Upper Body',
  date: 1_754_236_800_000,
  exerciseCount: 2,
  setCount: 6,
  volumeKg: 480,
  calories: 210,
  preview: ['Barbell Bench Press'],
}

describe('Log past-workout flow', () => {
  beforeEach(() => {
    mocks.createPastWorkout.mockReset().mockResolvedValue('w-past')
    mocks.navigate.mockReset()
    vi.mocked(useLiveQuery).mockReset().mockReturnValue([summary])
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('creates a dated past workout and opens its logger', async () => {
    const user = userEvent.setup()
    render(<Log />)

    await user.click(screen.getByRole('button', { name: '+ Add past workout' }))
    await user.clear(screen.getByLabelText('Workout name'))
    await user.type(screen.getByLabelText('Workout name'), 'Saturday Push')
    fireEvent.change(screen.getByLabelText('Workout date'), { target: { value: '2026-08-01' } })
    await user.click(screen.getByRole('button', { name: 'Create past workout' }))

    await waitFor(() => {
      expect(mocks.createPastWorkout).toHaveBeenCalledWith(
        'Saturday Push',
        localDateInputToMs('2026-08-01'),
      )
      expect(mocks.navigate).toHaveBeenCalledWith('/workout/w-past')
    })
  })

  it('reports an invalid calendar date without creating a workout', async () => {
    const user = userEvent.setup()
    render(<Log />)

    await user.click(screen.getByRole('button', { name: '+ Add past workout' }))
    fireEvent.change(screen.getByLabelText('Workout date'), { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: 'Create past workout' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Choose a valid workout date.')
    expect(mocks.createPastWorkout).not.toHaveBeenCalled()
  })
})

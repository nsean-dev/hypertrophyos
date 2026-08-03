// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ExerciseFeedback } from '../../types'
import ExerciseFeedbackControl from './ExerciseFeedbackControl'

const mocks = vi.hoisted(() => ({
  getExerciseFeedback: vi.fn(),
  saveExerciseFeedback: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/operations', () => ({
  getExerciseFeedback: mocks.getExerciseFeedback,
  saveExerciseFeedback: mocks.saveExerciseFeedback,
}))

vi.mock('../../ui/errors', () => ({
  reportError: vi.fn(),
}))

const FEEDBACK: ExerciseFeedback = {
  id: 'feedback:bench-press',
  exerciseId: 'bench-press',
  rating: 4,
  recommendation: 'more',
  restSeconds: 105,
  createdAt: 1000,
  updatedAt: 2000,
}

describe('ExerciseFeedbackControl', () => {
  beforeEach(() => {
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
    mocks.getExerciseFeedback.mockReset()
    mocks.saveExerciseFeedback.mockReset().mockResolvedValue(null)
  })

  afterEach(() => cleanup())

  it('saves a rating and recommendation preference', async () => {
    const user = userEvent.setup()
    render(<ExerciseFeedbackControl exerciseId="bench-press" />)

    await user.click(screen.getByRole('button', { name: '5 of 5' }))
    await user.click(screen.getByRole('button', { name: 'Recommend more' }))

    expect(mocks.saveExerciseFeedback).toHaveBeenNthCalledWith(1, 'bench-press', { rating: 5 })
    expect(mocks.saveExerciseFeedback).toHaveBeenNthCalledWith(2, 'bench-press', {
      recommendation: 'more',
    })
    expect(screen.getByText('Saved')).toBeVisible()
  })

  it('reflects existing feedback and toggles a selected choice off', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(FEEDBACK)
    const user = userEvent.setup()
    render(<ExerciseFeedbackControl exerciseId="bench-press" />)

    expect(screen.getByRole('button', { name: '4 of 5' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Recommend more' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('spinbutton', { name: 'Exercise rest default (seconds)' })).toHaveValue(105)

    await user.click(screen.getByRole('button', { name: '4 of 5' }))
    await user.click(screen.getByRole('button', { name: 'Recommend more' }))

    expect(mocks.saveExerciseFeedback).toHaveBeenNthCalledWith(1, 'bench-press', { rating: null })
    expect(mocks.saveExerciseFeedback).toHaveBeenNthCalledWith(2, 'bench-press', {
      recommendation: null,
    })
  })

  it('saves an exercise-specific rest default', async () => {
    const user = userEvent.setup()
    render(<ExerciseFeedbackControl exerciseId="bench-press" />)

    await user.type(screen.getByRole('spinbutton', { name: 'Exercise rest default (seconds)' }), '105')
    await user.click(screen.getByRole('button', { name: 'Save rest default' }))

    expect(mocks.saveExerciseFeedback).toHaveBeenCalledWith('bench-press', { restSeconds: 105 })
  })
})

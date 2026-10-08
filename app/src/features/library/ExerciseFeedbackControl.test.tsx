// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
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
    render(<ExerciseFeedbackControl exerciseId="bench-press" exerciseName="Bench Press" />)

    await user.click(screen.getByRole('button', { name: '5 of 5 for Bench Press' }))
    await user.click(screen.getByRole('button', { name: 'Recommend more for Bench Press' }))

    expect(mocks.saveExerciseFeedback).toHaveBeenNthCalledWith(1, 'bench-press', { rating: 5 })
    expect(mocks.saveExerciseFeedback).toHaveBeenNthCalledWith(2, 'bench-press', {
      recommendation: 'more',
    })
    expect(screen.getByText('Saved')).toBeVisible()
  })

  it('reflects existing feedback and toggles a selected choice off', async () => {
    vi.mocked(useLiveQuery).mockReturnValue(FEEDBACK)
    const user = userEvent.setup()
    render(<ExerciseFeedbackControl exerciseId="bench-press" exerciseName="Bench Press" />)

    expect(screen.getByRole('button', { name: '4 of 5 for Bench Press' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Recommend more for Bench Press' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('spinbutton', { name: 'Exercise rest default (seconds)' })).toHaveValue(105)

    await user.click(screen.getByRole('button', { name: '4 of 5 for Bench Press' }))
    await user.click(screen.getByRole('button', { name: 'Recommend more for Bench Press' }))

    expect(mocks.saveExerciseFeedback).toHaveBeenNthCalledWith(1, 'bench-press', { rating: null })
    expect(mocks.saveExerciseFeedback).toHaveBeenNthCalledWith(2, 'bench-press', {
      recommendation: null,
    })
  })

  it('saves an exercise-specific rest default', async () => {
    const user = userEvent.setup()
    render(<ExerciseFeedbackControl exerciseId="bench-press" exerciseName="Bench Press" />)

    await user.type(screen.getByRole('spinbutton', { name: 'Exercise rest default (seconds)' }), '105')
    await user.click(screen.getByRole('button', { name: 'Save rest default' }))

    expect(mocks.saveExerciseFeedback).toHaveBeenCalledWith('bench-press', { restSeconds: 105 })
  })

  /*
   * Feedback steers which exercises the generator picks next, so a control that claims a rating the
   * store rejected quietly biases future programming. The displayed state comes from the live query
   * rather than local state, which is what makes that safe - these pin that it stays that way, plus
   * the rest-default boundary and the write-once guarantee.
   */

  it('does not claim a rating the store refused', async () => {
    const user = userEvent.setup()
    vi.mocked(useLiveQuery).mockReturnValue(FEEDBACK)
    mocks.saveExerciseFeedback.mockRejectedValue(new Error('write failed'))
    render(<ExerciseFeedbackControl exerciseId="bench-press" exerciseName="Bench Press" />)

    await user.click(screen.getByRole('button', { name: '2 of 5 for Bench Press' }))

    // Says so plainly, and does not say "Saved".
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Feedback was not saved. Existing feedback is unchanged. Tap Retry.',
    )
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
    // The store still holds 4, so 4 stays pressed and the refused 2 does not.
    expect(screen.getByRole('button', { name: '4 of 5 for Bench Press' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '2 of 5 for Bench Press' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('accepts the longest allowed rest and refuses one second more', async () => {
    const user = userEvent.setup()
    render(<ExerciseFeedbackControl exerciseId="bench-press" exerciseName="Bench Press" />)
    const field = screen.getByRole('spinbutton', { name: 'Exercise rest default (seconds)' })

    await user.type(field, '3600')
    await user.click(screen.getByRole('button', { name: 'Save rest default' }))
    expect(mocks.saveExerciseFeedback).toHaveBeenCalledWith('bench-press', { restSeconds: 3600 })

    mocks.saveExerciseFeedback.mockClear()
    await user.clear(field)
    await user.type(field, '3601')
    await user.click(screen.getByRole('button', { name: 'Save rest default' }))

    // Refused at the boundary, and the refusal says nothing was written rather than going quiet.
    expect(mocks.saveExerciseFeedback).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('Nothing was saved.')
  })

  it('clears the rest default when the field is emptied', async () => {
    const user = userEvent.setup()
    vi.mocked(useLiveQuery).mockReturnValue(FEEDBACK)
    render(<ExerciseFeedbackControl exerciseId="bench-press" exerciseName="Bench Press" />)

    await user.clear(screen.getByRole('spinbutton', { name: 'Exercise rest default (seconds)' }))
    await user.click(screen.getByRole('button', { name: 'Save rest default' }))

    // Blank is an instruction to remove the override, not a validation failure.
    expect(mocks.saveExerciseFeedback).toHaveBeenCalledWith('bench-press', { restSeconds: null })
  })

  it('writes once when a rating is pressed twice in a row', async () => {
    const user = userEvent.setup()
    let release: (value: null) => void = () => {}
    mocks.saveExerciseFeedback.mockReturnValue(
      new Promise<null>((resolve) => {
        release = resolve
      }),
    )
    render(<ExerciseFeedbackControl exerciseId="bench-press" exerciseName="Bench Press" />)

    const star = screen.getByRole('button', { name: '5 of 5 for Bench Press' })
    await user.click(star)
    await user.click(star)

    /*
     * Two layers stop the second write - `disabled={saving}` on the button and the
     * `if (saving) return` guard in `save()` - and they are REDUNDANT. Removing either alone leaves
     * this green; it takes stripping both to redden it. A green run after a single-layer change is
     * not this test failing to bite.
     */
    expect(mocks.saveExerciseFeedback).toHaveBeenCalledTimes(1)
    await act(async () => {
      release(null)
    })
  })
})

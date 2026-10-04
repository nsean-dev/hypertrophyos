// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise } from '../../types'
import CustomExerciseForm from './CustomExerciseForm'

const mocks = vi.hoisted(() => ({
  createCustomExercise: vi.fn(),
  updateCustomExercise: vi.fn(),
  reportError: vi.fn(),
}))

vi.mock('../../db/operations', () => mocks)
vi.mock('../../ui/errors', () => ({
  formatErrorMessage: (_error: unknown, context?: string) => `${context}: safe failure`,
  reportError: (...args: unknown[]) => mocks.reportError(...args),
}))

const custom: Exercise = {
  id: 'custom_press',
  name: 'Custom Press',
  force: 'push',
  level: 'intermediate',
  mechanic: 'compound',
  equipment: 'dumbbell',
  note: 'Keep the elbows under the handles.',
  trackingMetric: 'weight',
  laterality: 'unilateral',
  category: 'strength',
  instructions: ['Brace.'],
  images: [],
  muscles: [
    { muscleGroupId: 1, role: 'primary', weight: 1 },
    { muscleGroupId: 3, role: 'secondary', weight: 0.5 },
  ],
  aliases: ['Old Press Name'],
  isCustom: true,
  source: 'user',
}

describe('CustomExerciseForm', () => {
  beforeEach(() => {
    mocks.createCustomExercise.mockReset().mockResolvedValue('custom_new')
    mocks.updateCustomExercise.mockReset().mockResolvedValue(undefined)
    mocks.reportError.mockReset()
  })

  it('keeps the required name invalid and does not save', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(<CustomExerciseForm onSaved={onSaved} onCancel={vi.fn()} />)

    const name = screen.getByLabelText('Name')
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))

    expect(name).toBeInvalid()
    expect(mocks.createCustomExercise).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('cancels without saving or reporting success', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    const onCancel = vi.fn()
    render(<CustomExerciseForm onSaved={onSaved} onCancel={onCancel} />)

    await user.type(screen.getByLabelText('Name'), 'Draft Press')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(mocks.createCustomExercise).not.toHaveBeenCalled()
    expect(mocks.updateCustomExercise).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('surfaces a rejected save through the shared error surface without reporting success', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    const error = new Error('Custom exercise write failed')
    mocks.createCustomExercise.mockRejectedValue(error)
    render(<CustomExerciseForm onSaved={onSaved} onCancel={vi.fn()} />)

    await user.type(screen.getByLabelText('Name'), 'Rejected Press')
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not save custom exercise: safe failure'))
    expect(mocks.reportError).toHaveBeenCalledWith(
      error,
      'Could not save custom exercise',
      expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
    )
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('creates a custom strength exercise with selected canonical muscles', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(<CustomExerciseForm onSaved={onSaved} onCancel={vi.fn()} />)

    await user.type(screen.getByLabelText('Name'), 'Landmine Press')
    await user.selectOptions(screen.getByLabelText('Primary muscle'), '2')
    await user.click(screen.getByRole('checkbox', { name: 'Chest' }))
    await user.type(screen.getByLabelText('Equipment'), 'landmine')
    await user.type(screen.getByLabelText('Exercise note'), 'Keep the handle close')
    await user.type(screen.getByLabelText('Alternate names'), 'Landmine Press Alt\nPress From a Landmine')
    await user.selectOptions(screen.getByLabelText('Primary tracking metric'), 'weight')
    await user.selectOptions(screen.getByLabelText('Exercise laterality'), 'unilateral')
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))

    expect(mocks.createCustomExercise).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Landmine Press',
      primaryMuscleGroupId: 2,
      secondaryMuscleGroupIds: [1],
      equipment: 'landmine',
      note: 'Keep the handle close',
      aliases: ['Landmine Press Alt', 'Press From a Landmine'],
      trackingMetric: 'weight',
      laterality: 'unilateral',
    }))
    expect(onSaved).toHaveBeenCalledWith('custom_new')
  })

  it('creates a custom cardio exercise for duration-based logging', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(<CustomExerciseForm onSaved={onSaved} onCancel={vi.fn()} />)

    await user.type(screen.getByLabelText('Name'), 'Incline Walk')
    await user.selectOptions(screen.getByLabelText('Exercise category'), 'cardio')
    expect(screen.getByText(/duration-based logging/i)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))

    expect(mocks.createCustomExercise).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Incline Walk',
      category: 'cardio',
    }))
    expect(onSaved).toHaveBeenCalledWith('custom_new')
  })

  it('stores the optional bodyweight contribution as a fraction', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(<CustomExerciseForm onSaved={onSaved} onCancel={vi.fn()} />)

    await user.type(screen.getByLabelText('Name'), 'Bodyweight Press')
    await user.type(screen.getByLabelText('Bodyweight contribution (percent)'), '80')
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))

    expect(mocks.createCustomExercise).toHaveBeenCalledWith(expect.objectContaining({
      bodyweightLoadFraction: 0.8,
    }))
  })

  it('updates an existing custom exercise without changing its id', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    render(<CustomExerciseForm initial={custom} onSaved={onSaved} onCancel={vi.fn()} />)

    const name = screen.getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Renamed Press')
    expect(screen.getByLabelText('Exercise note')).toHaveValue('Keep the elbows under the handles.')
    expect(screen.getByLabelText('Alternate names')).toHaveValue('Old Press Name')
    expect(screen.getByLabelText('Primary tracking metric')).toHaveValue('weight')
    expect(screen.getByLabelText('Exercise laterality')).toHaveValue('unilateral')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(mocks.updateCustomExercise).toHaveBeenCalledWith('custom_press', expect.objectContaining({
      name: 'Renamed Press',
      primaryMuscleGroupId: 1,
    }))
    expect(onSaved).toHaveBeenCalledWith('custom_press')
  })

  /*
   * The four properties below belong to the FORM, not to the writer behind it.
   *
   * Name trimming, the whitespace-only rejection and the bundled-name collision copy are all
   * guarantees of `buildCustomExerciseRecord` / `assertCustomExerciseNamesAvailable`, which run
   * before any `put` - so a rejected name already saves nothing - and they are pinned in
   * `customExercise.test.ts` and `operations.test.ts`. Restating them here would assert a mocked
   * function instead of real behaviour. What is genuinely unpinned is what this form does around
   * that writer when it says no.
   */

  it('keeps everything the user typed when the save is rejected', async () => {
    const user = userEvent.setup()
    mocks.createCustomExercise.mockRejectedValue(new Error('An exercise with this name already exists.'))
    render(<CustomExerciseForm onSaved={vi.fn()} onCancel={vi.fn()} />)

    await user.type(screen.getByLabelText('Name'), 'Landmine Press')
    await user.type(screen.getByLabelText('Exercise note'), 'Brace the ribs down.')
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    // A rejection the user can fix by renaming is worthless if it costs them the rest of the form.
    expect(screen.getByLabelText('Name')).toHaveValue('Landmine Press')
    expect(screen.getByLabelText('Exercise note')).toHaveValue('Brace the ribs down.')
  })

  it('stays usable after a rejection so the corrected name can be saved', async () => {
    const user = userEvent.setup()
    const onSaved = vi.fn()
    mocks.createCustomExercise
      .mockRejectedValueOnce(new Error('An exercise with this name already exists.'))
      .mockResolvedValueOnce('custom_new')
    render(<CustomExerciseForm onSaved={onSaved} onCancel={vi.fn()} />)

    await user.type(screen.getByLabelText('Name'), 'Bench Press')
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())

    // The submit button is disabled while saving; if the failure path did not clear that flag the
    // form would be locked for good and the only way out would be to lose the work.
    const submit = screen.getByRole('button', { name: 'Create exercise' })
    expect(submit).toBeEnabled()
    await user.type(screen.getByLabelText('Name'), ' Variation')
    await user.click(submit)
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('custom_new'))
  })

  it('creates one exercise when the submit button is pressed twice', async () => {
    const user = userEvent.setup()
    let release: (id: string) => void = () => {}
    mocks.createCustomExercise.mockReturnValue(
      new Promise<string>((resolve) => {
        release = resolve
      }),
    )
    render(<CustomExerciseForm onSaved={vi.fn()} onCancel={vi.fn()} />)

    await user.type(screen.getByLabelText('Name'), 'Landmine Press')
    const submit = screen.getByRole('button', { name: 'Create exercise' })
    await user.click(submit)
    await user.click(screen.getByRole('button', { name: 'Saving...' }))

    /*
     * A second write would land a duplicate row in the exercise catalog the generator reads from.
     *
     * Two layers stop it - `disabled={saving}` on the button and the `if (saving) return` guard in
     * `save()` - and they are REDUNDANT ON PURPOSE. Removing either one alone leaves this test
     * green because the other still holds; it takes stripping both to redden it (verified). So do
     * not read a green run after a single-layer change as this test failing to bite.
     */
    expect(mocks.createCustomExercise).toHaveBeenCalledTimes(1)
    await act(async () => {
      release('custom_new')
    })
  })

  it('sends the typed name through untouched so the catalog can judge it', async () => {
    const user = userEvent.setup()
    render(<CustomExerciseForm onSaved={vi.fn()} onCancel={vi.fn()} />)

    // The uniqueness check compares against what the user actually typed. A form that quietly
    // rewrote the name would be asking the catalog about a different exercise than the one saved.
    await user.type(screen.getByLabelText('Name'), 'Bench Press')
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))

    await waitFor(() => expect(mocks.createCustomExercise).toHaveBeenCalledTimes(1))
    expect(mocks.createCustomExercise.mock.calls[0][0]).toMatchObject({ name: 'Bench Press' })
  })
})

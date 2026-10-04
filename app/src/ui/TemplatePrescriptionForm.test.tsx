// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type {
  ProgramPrescriptionScope,
  TemplateExercisePrescriptionPatch,
} from '../db/operations'
import { TemplatePrescriptionForm } from './TemplatePrescriptionForm'
import type { TemplateExercise } from '../types'

const mocks = vi.hoisted(() => ({
  reportError: vi.fn(),
}))

vi.mock('./errors', () => ({
  reportError: (...args: unknown[]) => mocks.reportError(...args),
  surface: (promise: Promise<unknown>, context?: string) => promise.catch((error) => mocks.reportError(error, context)),
}))

afterEach(() => {
  cleanup()
  mocks.reportError.mockReset()
})

type OnSave = (patch: TemplateExercisePrescriptionPatch, scope: ProgramPrescriptionScope) => Promise<void>

const makeSlot = (overrides: Partial<TemplateExercise> = {}): TemplateExercise => ({
  id: 'te-bench',
  templateId: 'wt-upper',
  exerciseId: 'bench',
  orderIndex: 0,
  isFocus: true,
  supersetGroup: null,
  targetSets: 3,
  targetReps: 8,
  targetWeightKg: 80,
  setType: null,
  minReps: null,
  maxReps: null,
  progressionMode: null,
  tempoNotes: null,
  targetRir: null,
  targetDurationS: null,
  roundDurationsS: null,
  roundRestSeconds: null,
  warmupSets: null,
  restSeconds: 90,
  ...overrides,
})

function renderForm({
  slot = makeSlot(),
  disabled = false,
  supportsWarmup = true,
  programScoped = false,
  currentCycleIndex,
  onSave = async () => undefined,
}: {
  slot?: TemplateExercise
  disabled?: boolean
  supportsWarmup?: boolean
  programScoped?: boolean
  currentCycleIndex?: number
  onSave?: OnSave
} = {}) {
  render(
    <TemplatePrescriptionForm
      slot={slot}
      exerciseName="Bench Press"
      disabled={disabled}
      supportsWarmup={supportsWarmup}
      programScoped={programScoped}
      currentCycleIndex={currentCycleIndex}
      onSave={onSave}
    />,
  )
}

async function expectSaveError(message: string, onSave: ReturnType<typeof vi.fn>) {
  await waitFor(() => {
    expect(mocks.reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message }),
      'Could not save exercise prescription',
    )
  })
  expect(onSave).not.toHaveBeenCalled()
}

describe('TemplatePrescriptionForm', () => {
  it('initializes a strength slot and saves normalized numeric fields with the selected program scope', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave, programScoped: true, currentCycleIndex: 1 })

    expect(screen.getByRole('spinbutton', { name: 'Sets for Bench Press' })).toHaveValue(3)
    expect(screen.getByRole('spinbutton', { name: 'Reps for Bench Press' })).toHaveValue(8)
    expect(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Bench Press' })).toHaveValue(80)
    expect(screen.getByRole('spinbutton', { name: 'Rest for Bench Press' })).toHaveValue(90)

    const user = userEvent.setup()
    await user.clear(screen.getByRole('spinbutton', { name: 'Sets for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Sets for Bench Press' }), '4')
    await user.clear(screen.getByRole('spinbutton', { name: 'Reps for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Reps for Bench Press' }), '10')
    await user.clear(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Bench Press' }), '82.5')
    await user.clear(screen.getByRole('spinbutton', { name: 'Minimum reps for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Minimum reps for Bench Press' }), '8')
    await user.clear(screen.getByRole('spinbutton', { name: 'Maximum reps for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Maximum reps for Bench Press' }), '12')
    await user.clear(screen.getByRole('spinbutton', { name: 'Target RIR for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Target RIR for Bench Press' }), '2.6')
    await user.clear(screen.getByRole('textbox', { name: 'Tempo notes for Bench Press' }))
    await user.type(screen.getByRole('textbox', { name: 'Tempo notes for Bench Press' }), ' 3-1-1 ')
    await user.clear(screen.getByRole('spinbutton', { name: 'Rest for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Rest for Bench Press' }), '120')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Progression mode for Bench Press' }), 'reps_first')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Set type for Bench Press' }), 'backoff')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Apply prescription for Bench Press' }), 'all_program')
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave).toHaveBeenCalledWith({
      targetSets: 4,
      targetReps: 10,
      setType: 'backoff',
      minReps: 8,
      maxReps: 12,
      progressionMode: 'reps_first',
      tempoNotes: '3-1-1',
      targetRir: 3,
      targetWeightKg: 82.5,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      restSeconds: 120,
    }, 'all_program')
  })

  it('offers drop set and myo-reps as slot defaults alongside back-off and AMRAP', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    const select = screen.getByRole('combobox', { name: 'Set type for Bench Press' })
    expect(Array.from(select.querySelectorAll('option')).map((option) => option.value)).toEqual([
      '', 'backoff', 'amrap', 'drop', 'myo',
    ])

    const user = userEvent.setup()
    await user.selectOptions(select, 'drop')
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave.mock.calls[0][0]).toMatchObject({ setType: 'drop' })
  })

  it('preselects an authored myo-reps default and can save it unchanged', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave, slot: makeSlot({ setType: 'myo' }) })

    expect(screen.getByRole('combobox', { name: 'Set type for Bench Press' })).toHaveValue('myo')

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave.mock.calls[0][0]).toMatchObject({ setType: 'myo' })
  })

  it('turns blank optional values into null and passes the current-cycle scope', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({
      onSave,
      programScoped: true,
      currentCycleIndex: 0,
      slot: makeSlot({
        setType: 'backoff',
        minReps: 6,
        maxReps: 10,
        progressionMode: 'weight_first',
        tempoNotes: '2-0-2',
        targetRir: 2,
      }),
    })

    const user = userEvent.setup()
    await user.clear(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Bench Press' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Minimum reps for Bench Press' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Maximum reps for Bench Press' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Target RIR for Bench Press' }))
    await user.clear(screen.getByRole('textbox', { name: 'Tempo notes for Bench Press' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Rest for Bench Press' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Progression mode for Bench Press' }), '')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Set type for Bench Press' }), '')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Apply prescription for Bench Press' }), 'current_cycle')
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave).toHaveBeenCalledWith({
      targetSets: 3,
      targetReps: 8,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetWeightKg: null,
      targetDurationS: null,
      roundDurationsS: null,
      roundRestSeconds: null,
      warmupSets: null,
      restSeconds: null,
    }, 'current_cycle')
  })

  it.each([
    { value: '-1', message: 'Weight must be blank or a non-negative number.' },
    { value: '1e999', message: 'Weight must be blank or a non-negative number.' },
  ])('rejects negative or non-finite weight input ($value)', async ({ value, message }) => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    const field = screen.getByRole('spinbutton', { name: 'Weight in kilograms for Bench Press' })
    Object.defineProperty(field, 'value', { configurable: true, writable: true, value })
    fireEvent.change(field)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await expectSaveError(message, onSave)
  })

  it('rejects target RIR outside the documented range', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Target RIR for Bench Press' }), { target: { value: '11' } })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await expectSaveError('Target RIR must be blank or a number from 0 through 10.', onSave)
  })

  it('rejects non-whole rep bounds before saving', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    fireEvent.change(screen.getByRole('spinbutton', { name: 'Minimum reps for Bench Press' }), { target: { value: '1.5' } })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await expectSaveError('Minimum reps must be blank or a whole number of at least 1.', onSave)
  })

  it.each([
    { label: 'Progression mode for Bench Press', value: 'invalid-progress' },
    { label: 'Set type for Bench Press', value: 'invalid-set-type' },
  ])('rejects an invalid $label value', async ({ label, value }) => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    const select = screen.getByRole('combobox', { name: label })
    const option = document.createElement('option')
    option.value = value
    option.textContent = 'Invalid'
    select.append(option)
    const user = userEvent.setup()
    await user.selectOptions(select, value)
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(
      expect.any(Error),
      'Could not save exercise prescription',
    ))
    expect(onSave).not.toHaveBeenCalled()
  })

  it('rejects malformed authored warm-up rows without saving', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Add warm-up ramp for Bench Press' }))
    await user.clear(screen.getByRole('spinbutton', { name: 'Warm-up 1 reps for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Warm-up 1 reps for Bench Press' }), '1.5')
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await expectSaveError('Warm-up 1 reps must be a whole number of at least 1.', onSave)
  })

  it('saves timed prescriptions with exact round schedules and clears strength-only fields', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({
      onSave,
      slot: makeSlot({
        setType: 'backoff',
        minReps: 6,
        maxReps: 10,
        progressionMode: 'reps_first',
        tempoNotes: '3-1-1',
        targetRir: 2,
        warmupSets: [{ reps: 5, weightKg: 40 }],
      }),
    })

    const user = userEvent.setup()
    await user.clear(screen.getByRole('spinbutton', { name: 'Duration for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Duration for Bench Press' }), '30')
    expect(screen.queryByText('Warm-up plan')).not.toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Reps for Bench Press' })).toBeDisabled()
    expect(screen.getByRole('spinbutton', { name: 'Weight in kilograms for Bench Press' })).toBeDisabled()
    expect(screen.getByRole('spinbutton', { name: 'Reps for Bench Press' })).toHaveValue(null)
    await user.type(screen.getByRole('textbox', { name: 'Round durations for Bench Press' }), '30, 45, 60')
    await user.type(screen.getByRole('textbox', { name: 'Round rest for Bench Press' }), '10, 15, 20')
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave).toHaveBeenCalledWith({
      targetSets: 3,
      targetReps: null,
      setType: null,
      minReps: null,
      maxReps: null,
      progressionMode: null,
      tempoNotes: null,
      targetRir: null,
      targetWeightKg: null,
      targetDurationS: 30,
      roundDurationsS: [30, 45, 60],
      roundRestSeconds: [10, 15, 20],
      warmupSets: null,
      restSeconds: 90,
    }, 'this_day')
  })

  it('rejects a round schedule whose values do not match the target set count', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    const user = userEvent.setup()
    await user.clear(screen.getByRole('spinbutton', { name: 'Duration for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Duration for Bench Press' }), '30')
    await user.type(screen.getByRole('textbox', { name: 'Round durations for Bench Press' }), '30, 45')
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await expectSaveError('Round durations must contain exactly 3 values.', onSave)
  })

  it('keeps warm-up ramps ordered, caps them at four, and persists the remaining rows', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    const user = userEvent.setup()
    for (let index = 0; index < 4; index += 1) {
      await user.click(screen.getByRole('button', { name: 'Add warm-up ramp for Bench Press' }))
    }
    expect(screen.getByRole('button', { name: 'Warm-up plan is full' })).toBeDisabled()
    for (let index = 1; index <= 4; index += 1) {
      const reps = screen.getByRole('spinbutton', { name: `Warm-up ${index} reps for Bench Press` })
      await user.clear(reps)
      await user.type(reps, String(index + 5))
    }
    await user.click(screen.getByRole('button', { name: 'Remove warm-up 2 for Bench Press' }))

    expect(screen.getByRole('spinbutton', { name: 'Warm-up 1 reps for Bench Press' })).toHaveValue(6)
    expect(screen.getByRole('spinbutton', { name: 'Warm-up 2 reps for Bench Press' })).toHaveValue(8)
    expect(screen.getByRole('spinbutton', { name: 'Warm-up 3 reps for Bench Press' })).toHaveValue(9)
    expect(screen.queryByRole('spinbutton', { name: 'Warm-up 4 reps for Bench Press' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      warmupSets: [
        { reps: 6, weightKg: null },
        { reps: 8, weightKg: null },
        { reps: 9, weightKg: null },
      ],
    }), 'this_day')
  })

  it('omits and ignores authored warm-ups when the slot does not support them', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({
      onSave,
      supportsWarmup: false,
      slot: makeSlot({ warmupSets: [{ reps: 5, weightKg: 20 }] }),
    })

    expect(screen.queryByText('Warm-up plan')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /warm-up ramp/i })).not.toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ warmupSets: null }), 'this_day')
  })

  it('disables duplicate submission while pending and reports rejected saves', async () => {
    let release: () => void = () => undefined
    const onSave = vi.fn<OnSave>(async () => new Promise<void>((resolve) => {
      release = resolve
    }))
    renderForm({ onSave })

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Saving...' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    release()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save prescription' })).toBeEnabled())

    cleanup()
    const error = new Error('quota exceeded')
    const rejectedSave = vi.fn<OnSave>(async () => { throw error })
    renderForm({ onSave: rejectedSave })
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(error, 'Could not save exercise prescription'))
  })
})

/*
 * Two things this form does NOT decide, verified rather than assumed and so deliberately not
 * restated here:
 *
 * - an inverted rep range is refused by `normalizeTemplateRepRange` in `db/operations.ts`, which
 *   throws "maxReps must be greater than or equal to minReps" and also requires both bounds to be
 *   set together;
 * - the weight field is kilograms unconditionally - its visible label says so - so there is no unit
 *   conversion to get wrong here.
 *
 * What the form owns is handing the producer exactly what was typed, so that judgement happens on
 * the real values.
 */
describe('TemplatePrescriptionForm - passing the range through for judgement', () => {
  it('sends an inverted rep range on unchanged instead of quietly reordering it', async () => {
    const onSave = vi.fn<OnSave>(async () => undefined)
    renderForm({ onSave })

    const user = userEvent.setup()
    await user.clear(screen.getByRole('spinbutton', { name: 'Minimum reps for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Minimum reps for Bench Press' }), '12')
    await user.clear(screen.getByRole('spinbutton', { name: 'Maximum reps for Bench Press' }))
    await user.type(screen.getByRole('spinbutton', { name: 'Maximum reps for Bench Press' }), '5')
    await user.click(screen.getByRole('button', { name: 'Save prescription' }))

    /*
     * Swapping them here would turn "12 to 5" into a valid-looking "5 to 12" and save a
     * prescription the lifter never wrote. The refusal is the producer's job; the form's job is not
     * to hide the mistake before it gets there.
     */
    await waitFor(() => expect(onSave).toHaveBeenCalled())
    expect(onSave.mock.calls[0][0]).toMatchObject({ minReps: 12, maxReps: 5 })
  })
})

describe('TemplatePrescriptionForm - the weight unit is in the accessible name', () => {
  it('tells a screen-reader user the prescription weight is in kilograms', () => {
    renderForm({ onSave: vi.fn<OnSave>(async () => undefined) })

    /*
     * The visible label reads "Weight (kilograms)", but an aria-label REPLACES the visible label in
     * the accessible name rather than adding to it - so without the unit here, a screen-reader user
     * heard "Weight for Bench Press" and nothing about kilograms.
     *
     * This field is kg unconditionally, whatever display units the lifter uses elsewhere in the
     * app. Someone working in pounds who enters 225 meaning pounds prescribes 225 kg, about 496 lb.
     */
    expect(screen.getByRole('spinbutton', { name: /weight in kilograms/i })).toBeInTheDocument()
    expect(screen.queryByRole('spinbutton', { name: 'Weight for Bench Press' })).toBeNull()
  })
})

// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router'
import { DEFAULT_PLAN } from '../../db/db'
import type { ExerciseSet, SetSegment, WorkoutExercise } from '../../types'
import ExerciseLogCard from './ExerciseLogCard'
import GuidedExerciseLogCard from './GuidedExerciseLogCard'

const mocks = vi.hoisted(() => ({
  rows: [] as ExerciseSet[],
  logGroupedSet: vi.fn(), logSet: vi.fn(), addSetSegment: vi.fn(), updateSetSegment: vi.fn(), deleteSetSegment: vi.fn(),
  reportError: vi.fn(), onSetLogged: vi.fn(), onNext: vi.fn(),
}))
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => mocks.rows }))
vi.mock('../../db/content', () => ({ getExercise: () => ({ id: 'lift', name: 'Test lift', equipment: 'dumbbell', category: 'strength', isCustom: true, laterality: 'unilateral' }) }))
vi.mock('../../db/operations', () => ({
  logGroupedSet: mocks.logGroupedSet, logSet: mocks.logSet,
  addSetSegment: mocks.addSetSegment, updateSetSegment: mocks.updateSetSegment, deleteSetSegment: mocks.deleteSetSegment,
  updateSet: vi.fn(), deleteSet: vi.fn(), removeWorkoutExercise: vi.fn(), replaceWorkoutExercise: vi.fn(), applyProgramReplacementFromWorkout: vi.fn(),
}))
vi.mock('../../ui/hooks', () => ({ usePlanConfig: () => DEFAULT_PLAN, usePreviousExercisePerformance: () => undefined }))
vi.mock('../../engines/replacement', () => ({ listReplacementCandidates: () => [] }))
vi.mock('../../ui/errors', () => ({ reportError: mocks.reportError, surface: vi.fn() }))
vi.mock('../library/ExerciseFeedbackControl', () => ({ default: () => null }))
vi.mock('./PreviousPerformance', () => ({ default: () => null }))

const slot: WorkoutExercise = { id: 'we1', workoutId: 'w1', exerciseId: 'lift', orderIndex: 0, isFocus: false, supersetGroup: null, targetSets: 1, targetReps: 8, targetWeightKg: 80, restSeconds: 90, progressionAction: null, progressionReasons: [] }
const parent: ExerciseSet = { id: 's1', workoutExerciseId: 'we1', setIndex: 0, setType: 'myo', reps: 8, weightKg: 60, partialReps: 1, multiplier: 2, rir: 1, hitFailure: true, side: 'left', isWarmup: false, durationS: null, distanceM: null, incline: null, resistance: null, note: 'Keep chest up', loggedAt: 1000 }
const child: SetSegment = { id: 'b1', exerciseSetId: 's1', segmentIndex: 0, reps: 4, weightKg: 50, partialReps: 2, rir: 0, hitFailure: true, restSeconds: 15, loggedAt: 1000 }

describe.each(['standard', 'guided'] as const)('%s grouped set logging', (mode) => {
  function card(segments: SetSegment[] = [], units: 'kg' | 'lb' = 'kg', we: WorkoutExercise = slot) {
    const props = { we, units, onSetLogged: mocks.onSetLogged, segmentsBySet: new Map([['s1', segments]]) }
    return <MemoryRouter>{mode === 'standard' ? <ExerciseLogCard {...props} /> : <GuidedExerciseLogCard {...props} onPrevious={() => {}} onNext={mocks.onNext} isFirst isLast={false} />}</MemoryRouter>
  }
  const submit = () => screen.getByRole('button', { name: mode === 'standard' ? 'Log grouped set for Test lift' : 'Log set for Test lift' })
  const copy = () => screen.getByRole('button', { name: 'Copy last set for Test lift' })
  const warmup = () => screen.getByTitle('warm-up set')

  beforeEach(() => {
    mocks.rows = []
    vi.clearAllMocks()
    mocks.logGroupedSet.mockReset().mockResolvedValue('group1')
    mocks.logSet.mockReset().mockResolvedValue('ordinary')
    mocks.addSetSegment.mockReset().mockResolvedValue('b2')
    mocks.updateSetSegment.mockReset().mockResolvedValue(undefined)
    mocks.deleteSetSegment.mockReset().mockResolvedValue(undefined)
  })
  afterEach(cleanup)

  async function fillGroup(user: ReturnType<typeof userEvent.setup>, type = 'myo') {
    await user.selectOptions(screen.getByLabelText('Side for new Test lift set'), 'right')
    await user.type(screen.getByPlaceholderText('8'), '10')
    await user.type(screen.getByPlaceholderText('80'), '60')
    await user.type(screen.getByLabelText('Note for new Test lift set'), 'group cue')
    await user.selectOptions(screen.getByLabelText('Set type for new Test lift set'), type)
    await user.type(screen.getByLabelText('Reps for Test lift, new set bout 1'), '4')
  }

  it('saves a complete group once, guards pending submission, and fires rest/advance only after success', async () => {
    let finish!: (value: string) => void
    mocks.logGroupedSet.mockReturnValueOnce(new Promise<string>((resolve) => { finish = resolve }))
    render(card())
    const user = userEvent.setup()
    await fillGroup(user)
    fireEvent.click(submit())
    fireEvent.click(submit())
    expect(mocks.logGroupedSet).toHaveBeenCalledTimes(1)
    expect(mocks.logGroupedSet).toHaveBeenCalledWith('we1', expect.objectContaining({ reps: 10, weightKg: 60, setType: 'myo', side: 'right', note: 'group cue' }), [expect.objectContaining({ reps: 4, weightKg: 60, restSeconds: 15 })])
    expect(submit()).toBeDisabled()
    if (mode === 'guided') expect(screen.getByRole('button', { name: 'Next exercise →' })).toBeDisabled()
    expect(mocks.logSet).not.toHaveBeenCalled()
    expect(mocks.onSetLogged).not.toHaveBeenCalled()
    expect(mocks.onNext).not.toHaveBeenCalled()
    await act(async () => finish('group1'))
    expect(mocks.onSetLogged).toHaveBeenCalledExactlyOnceWith(90)
    expect(mocks.onNext).toHaveBeenCalledTimes(mode === 'guided' ? 1 : 0)
    expect(screen.getByLabelText('Note for new Test lift set')).toHaveValue('')
    expect(screen.queryByLabelText('Reps for Test lift, new set bout 1')).not.toBeInTheDocument()
  })

  it('retains parent and child drafts after failure and allows a corrected retry', async () => {
    mocks.logGroupedSet.mockRejectedValueOnce(new Error('Storage full'))
    render(card())
    const user = userEvent.setup()
    await fillGroup(user, 'drop')
    await user.click(submit())
    await waitFor(() => expect(mocks.reportError).toHaveBeenCalledWith(expect.any(Error), 'Could not log set'))
    expect(screen.getByPlaceholderText('8')).toHaveValue('10')
    expect(screen.getByLabelText('Note for new Test lift set')).toHaveValue('group cue')
    expect(screen.getByLabelText('Reps for Test lift, new set bout 1')).toHaveValue('4')
    expect(mocks.onSetLogged).not.toHaveBeenCalled()
    expect(mocks.onNext).not.toHaveBeenCalled()
    await user.clear(screen.getByLabelText('Reps for Test lift, new set bout 1'))
    await user.type(screen.getByLabelText('Reps for Test lift, new set bout 1'), '5')
    await user.click(submit())
    expect(mocks.logGroupedSet).toHaveBeenLastCalledWith('we1', expect.any(Object), [expect.objectContaining({ reps: 5, restSeconds: null })])
    expect(mocks.onSetLogged).toHaveBeenCalledTimes(1)
  })

  it('copies ordered child drafts in display units and retains the selected unilateral side', async () => {
    mocks.rows = [parent]
    render(card([{ ...child, id: 'b2', segmentIndex: 1, reps: 2 }, child], 'lb'))
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Side for new Test lift set'), 'right')
    await user.click(copy())
    expect(screen.getByLabelText('Set type for new Test lift set')).toHaveValue('myo')
    expect(screen.getByLabelText('Side for new Test lift set')).toHaveValue('right')
    expect(screen.getByLabelText('Reps for Test lift, new set bout 1')).toHaveValue('4')
    expect(screen.getByLabelText('Reps for Test lift, new set bout 2')).toHaveValue('2')
    expect(screen.getByLabelText('Weight (lb) for Test lift, new set bout 1')).toHaveValue('110.23')
    expect(screen.getByLabelText('Rest before (seconds) for Test lift, new set bout 1')).toHaveValue('15')
    expect(screen.getByLabelText('Failure for Test lift, new set bout 1')).toBeChecked()
    expect(mocks.logGroupedSet).not.toHaveBeenCalled()
  })

  it.each(['drop', 'myo'] as const)('seeds one empty bout when the slot prescribes a %s default', (type) => {
    render(card([], 'kg', { ...slot, setType: type }))
    expect(screen.getByLabelText('Set type for new Test lift set')).toHaveValue(type)
    expect(screen.getByLabelText('Reps for Test lift, new set bout 1')).toHaveValue('')
    expect(mocks.logGroupedSet).not.toHaveBeenCalled()
  })

  it('leaves an ordinary back-off/AMRAP default as a single working set with no seeded bout', () => {
    render(card([], 'kg', { ...slot, setType: 'backoff' }))
    expect(screen.getByLabelText('Set type for new Test lift set')).toHaveValue('backoff')
    expect(screen.queryByLabelText('Reps for Test lift, new set bout 1')).not.toBeInTheDocument()
  })

  it('clears warm-up on grouped selection and clears unsaved bouts when switching to warm-up', async () => {
    render(card())
    const user = userEvent.setup()
    await user.click(warmup())
    await user.selectOptions(screen.getByLabelText('Set type for new Test lift set'), 'myo')
    expect(warmup()).not.toBeChecked()
    expect(screen.getByLabelText('Rest before (seconds) for Test lift, new set bout 1')).toHaveValue('15')
    await user.click(warmup())
    expect(warmup()).toBeChecked()
    expect(screen.getByLabelText('Set type for new Test lift set')).toHaveValue('normal')
    expect(screen.queryByLabelText('Reps for Test lift, new set bout 1')).not.toBeInTheDocument()
    expect(mocks.logGroupedSet).not.toHaveBeenCalled()
  })

  it('requires a child and rejects invalid fields without silently dropping entered data', async () => {
    render(card())
    const user = userEvent.setup()
    await fillGroup(user)
    await user.type(screen.getByLabelText('Rest before (seconds) for Test lift, new set bout 1'), '.5')
    await user.click(submit())
    expect(mocks.logGroupedSet).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Rest before (seconds) for Test lift, new set bout 1')).toHaveValue('15.5')
    await user.click(screen.getByRole('button', { name: 'Remove draft bout 1 for Test lift' }))
    // The operation is also authoritative for an empty group.
    mocks.logGroupedSet.mockRejectedValueOnce(new Error('Add at least one follow-on bout'))
    await user.click(submit())
    expect(mocks.onSetLogged).not.toHaveBeenCalled()
  })

  it('corrects saved bouts with explicit confirmation and preserves failed edits without rest or navigation', async () => {
    mocks.rows = [parent]
    const view = render(card([child]))
    const user = userEvent.setup()
    expect(screen.getByRole('group', { name: 'Follow-on bouts for Test lift set 1' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Edit Test lift set 1 bout 1' }))
    for (const name of [
      'Reps for Test lift set 1 bout 1',
      'Weight (kg) for Test lift set 1 bout 1',
      'Partial reps for Test lift set 1 bout 1',
      'RIR for Test lift set 1 bout 1',
      'Rest before (seconds) for Test lift set 1 bout 1',
      'Failure for Test lift set 1 bout 1',
    ]) {
      expect(screen.getByLabelText(name)).toBeVisible()
    }
    expect(screen.getByRole('button', { name: 'Cancel editing bout 1 for Test lift set 1' })).toBeVisible()
    await user.clear(screen.getByLabelText('Reps for Test lift set 1 bout 1'))
    await user.type(screen.getByLabelText('Reps for Test lift set 1 bout 1'), '6')
    mocks.updateSetSegment.mockRejectedValueOnce(new Error('Write failed'))
    await user.click(screen.getByRole('button', { name: 'Save bout 1 for Test lift set 1' }))
    expect(screen.getByLabelText('Reps for Test lift set 1 bout 1')).toHaveValue('6')
    await user.click(screen.getByRole('button', { name: 'Save bout 1 for Test lift set 1' }))
    expect(mocks.updateSetSegment).toHaveBeenLastCalledWith('b1', expect.objectContaining({ reps: 6, weightKg: 50, restSeconds: 15 }))
    await user.click(screen.getByRole('button', { name: 'Delete Test lift set 1 bout 1' }))
    expect(mocks.deleteSetSegment).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep Test lift set 1 bout 1' }))
    expect(mocks.deleteSetSegment).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete Test lift set 1 bout 1' }))
    await user.click(screen.getByRole('button', { name: 'Confirm delete Test lift set 1 bout 1' }))
    expect(mocks.deleteSetSegment).toHaveBeenCalledExactlyOnceWith('b1')
    view.rerender(card([]))
    await user.click(screen.getByRole('button', { name: 'Add bout to Test lift set 1' }))
    await user.type(screen.getByLabelText('Reps for Test lift set 1 bout 1'), '3')
    await user.click(screen.getByRole('button', { name: 'Save bout 1 for Test lift set 1' }))
    expect(mocks.addSetSegment).toHaveBeenCalledWith('s1', expect.objectContaining({ reps: 3, weightKg: 60, restSeconds: 15 }))
    expect(mocks.logGroupedSet).not.toHaveBeenCalled()
    expect(mocks.onSetLogged).not.toHaveBeenCalled()
    expect(mocks.onNext).not.toHaveBeenCalled()
  })

  if (mode === 'guided') it('uses quick log only to fill the parent while a group is being drafted', async () => {
    render(card())
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Side for new Test lift set'), 'left')
    await user.selectOptions(screen.getByLabelText('Set type for new Test lift set'), 'drop')
    await user.click(screen.getByRole('button', { name: 'Fill target reps and weight for Test lift' }))
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 150)) })
    expect(screen.getByPlaceholderText('8')).toHaveValue('8')
    expect(screen.getByPlaceholderText('80')).toHaveValue('80')
    expect(mocks.logSet).not.toHaveBeenCalled()
    expect(mocks.logGroupedSet).not.toHaveBeenCalled()
    expect(mocks.onNext).not.toHaveBeenCalled()
  })
})

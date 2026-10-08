// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { MemoryRouter } from 'react-router'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Exercise, ExerciseSet, WorkoutExercise } from '../../types'
import ActivityLogCard from './ActivityLogCard'

const mocks = vi.hoisted(() => ({
  getExercise: vi.fn(),
  getExerciseFeedback: vi.fn(),
  saveExerciseFeedback: vi.fn(),
  logSet: vi.fn(),
  updateSet: vi.fn(),
  deleteSet: vi.fn(),
  removeWorkoutExercise: vi.fn(),
  reportError: vi.fn(),
  surface: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: {},
}))

vi.mock('../../db/content', () => ({
  getExercise: mocks.getExercise,
}))

vi.mock('../../db/operations', () => ({
  getExerciseFeedback: mocks.getExerciseFeedback,
  saveExerciseFeedback: mocks.saveExerciseFeedback,
  logSet: mocks.logSet,
  updateSet: mocks.updateSet,
  deleteSet: mocks.deleteSet,
  removeWorkoutExercise: mocks.removeWorkoutExercise,
}))

vi.mock('../../ui/errors', () => ({
  reportError: mocks.reportError,
  surface: mocks.surface,
}))

const cardio: Exercise = {
  id: 'treadmill',
  name: 'Treadmill',
  force: null,
  level: 'beginner',
  mechanic: null,
  equipment: 'machine',
  note: 'Keep an even pace.',
  category: 'cardio',
  instructions: [],
  images: [],
  muscles: [],
  isCustom: false,
  source: 'test',
}

const stretching: Exercise = { ...cardio, id: 'hamstring-stretch', name: 'Hamstring Stretch', category: 'stretching' }
const timedStrength: Exercise = { ...cardio, id: 'plank', name: 'Plank', category: 'strength', equipment: 'body only' }

const workoutExercise: WorkoutExercise = {
  id: 'we-cardio',
  workoutId: 'workout-1',
  exerciseId: cardio.id,
  orderIndex: 0,
  isFocus: false,
  supersetGroup: null,
  targetSets: 3,
  targetReps: null,
  targetWeightKg: null,
  restSeconds: 60,
  progressionAction: null,
  progressionReasons: [],
  selectionReasons: ['Cardio activity enabled in your plan.'],
}

function makeSet(overrides: Partial<ExerciseSet> = {}): ExerciseSet {
  return {
    id: 'set-1',
    workoutExerciseId: workoutExercise.id,
    setIndex: 0,
    reps: null,
    weightKg: null,
    durationS: 120,
    distanceM: 1000,
    incline: 2,
    resistance: 4,
    isWarmup: false,
    note: null,
    multiplier: 1,
    rir: null,
    hitFailure: false,
    loggedAt: 1,
    ...overrides,
  }
}

let setRows: ExerciseSet[] = []

function cardElement(overrides: Partial<ComponentProps<typeof ActivityLogCard>> = {}) {
  return (
    <MemoryRouter>
      <ActivityLogCard we={workoutExercise} onSetLogged={vi.fn()} {...overrides} />
    </MemoryRouter>
  )
}

function renderCard(overrides: Partial<ComponentProps<typeof ActivityLogCard>> = {}) {
  return render(cardElement(overrides))
}

describe('ActivityLogCard', () => {
  beforeEach(() => {
    setRows = []
    mocks.getExercise.mockReset().mockReturnValue(cardio)
    mocks.getExerciseFeedback.mockReset()
    mocks.saveExerciseFeedback.mockReset().mockResolvedValue(null)
    mocks.logSet.mockReset().mockResolvedValue('set-1')
    mocks.updateSet.mockReset().mockResolvedValue(undefined)
    mocks.deleteSet.mockReset().mockResolvedValue(undefined)
    mocks.removeWorkoutExercise.mockReset().mockResolvedValue(undefined)
    mocks.reportError.mockReset()
    mocks.surface.mockReset()
    vi.mocked(useLiveQuery).mockReset().mockImplementation(() => setRows)
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('labels the activity logging action with the exercise name', () => {
    renderCard()

    expect(screen.getByRole('button', { name: 'Log Cardio for Treadmill' })).toBeVisible()
  })

  it('names activity entry fields with their exercise while keeping visible labels', () => {
    renderCard()

    expect(screen.getByLabelText('Duration for Treadmill in seconds')).toBeVisible()
    expect(screen.getByLabelText('Distance for Treadmill in meters')).toBeVisible()
    expect(screen.getByLabelText('Incline for Treadmill in percent')).toBeVisible()
    expect(screen.getByLabelText('Resistance for Treadmill')).toBeVisible()
    expect(screen.getByLabelText('Note for Treadmill activity')).toBeVisible()
    expect(screen.getByLabelText('Warm-up for Treadmill activity')).toBeVisible()
    expect(screen.getByText('Duration (seconds)')).toBeVisible()
  })

  it('labels a saved activity delete action with its exercise and set number', () => {
    setRows = [makeSet({ id: 'saved-cardio-set', setIndex: 0 })]
    renderCard()

    expect(screen.getByRole('button', { name: 'Delete set 1 for Treadmill' })).toBeVisible()
  })

  it('names saved activity fields with their activity and set number', () => {
    setRows = [makeSet({ id: 'saved-cardio-set', setIndex: 0 })]
    renderCard()

    for (const name of [
      'Duration for Treadmill set 1',
      'Distance for Treadmill set 1',
      'Incline for Treadmill set 1',
      'Resistance for Treadmill set 1',
      'Note for Treadmill set 1',
    ]) {
      expect(screen.getByLabelText(name)).toBeVisible()
    }
  })

  it('logs cardio duration and optional machine metrics through the existing set operation', async () => {
    const onSetLogged = vi.fn()
    const user = userEvent.setup()
    renderCard({ onSetLogged })

    await user.type(screen.getByLabelText('Duration for Treadmill in seconds'), '600')
    await user.type(screen.getByLabelText('Distance for Treadmill in meters'), '5000')
    await user.type(screen.getByLabelText('Incline for Treadmill in percent'), '3')
    await user.type(screen.getByLabelText('Resistance for Treadmill'), '6')
    await user.type(screen.getByLabelText('Note for Treadmill activity'), '  easy pace  ')
    await user.click(screen.getByRole('button', { name: 'Log Cardio for Treadmill' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: null,
        weightKg: null,
        durationS: 600,
        distanceM: 5000,
        incline: 3,
        resistance: 6,
        isWarmup: false,
        multiplier: 1,
        rir: null,
        hitFailure: false,
        note: 'easy pace',
      })
      expect(onSetLogged).toHaveBeenCalledWith(workoutExercise.restSeconds)
    })
  })

  it('hides completed warm-up rows without hiding working rows', async () => {
    setRows = [
      makeSet({ id: 'warmup-set', setIndex: 0, durationS: 41, isWarmup: true }),
      makeSet({ id: 'working-set', setIndex: 1, durationS: 73 }),
    ]
    const user = userEvent.setup()

    renderCard()

    expect(screen.getByDisplayValue('41')).toBeVisible()
    expect(screen.getByDisplayValue('73')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Hide warm-ups' }))

    expect(screen.queryByDisplayValue('41')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('73')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Show warm-ups' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Show warm-ups' }))
    expect(screen.getByDisplayValue('41')).toBeVisible()
  })

  it('shows the compact feedback control during active activity logging', () => {
    renderCard()

    expect(screen.getByText('Keep an even pace.')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Exercise feedback' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Exclude for Treadmill' })).toBeVisible()
  })

  it('shows why the generator selected the activity', async () => {
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByText('Why this exercise?', { exact: true }))

    expect(screen.getByText('Cardio activity enabled in your plan.')).toBeVisible()
  })

  it('logs a timed stretching activity and rejects an empty duration', async () => {
    mocks.getExercise.mockReturnValue(stretching)
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByRole('button', { name: 'Log Timed for Hamstring Stretch' }))
    expect(screen.getByText('Enter a positive duration before logging this activity. No activity was saved.')).toBeVisible()
    expect(mocks.logSet).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Duration for Hamstring Stretch in seconds'), '45')
    await user.click(screen.getByRole('button', { name: 'Log Timed for Hamstring Stretch' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(workoutExercise.id, {
        reps: null,
        weightKg: null,
        durationS: 45,
        distanceM: null,
        incline: null,
        resistance: null,
        isWarmup: false,
        multiplier: 1,
        rir: null,
        hitFailure: false,
        note: null,
      })
    })
  })

  it('uses a generated strength interval target as the timer starting value', async () => {
    mocks.getExercise.mockReturnValue(timedStrength)
    const user = userEvent.setup()
    const timedWorkoutExercise = {
      ...workoutExercise,
      exerciseId: timedStrength.id,
      targetSets: 1,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
    }
    renderCard({ we: timedWorkoutExercise })

    expect(screen.getByText(/target 30s/)).toBeVisible()
    expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('30')
    await user.click(screen.getByRole('button', { name: 'Log Timed interval for Plank' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(timedWorkoutExercise.id, {
        reps: null,
        weightKg: null,
        durationS: 30,
        distanceM: null,
        incline: null,
        resistance: null,
        isWarmup: false,
        multiplier: 1,
        rir: null,
        hitFailure: false,
        note: null,
      })
    })
  })

  it('shows timed round progress and carries the target duration into the next round', async () => {
    mocks.getExercise.mockReturnValue(timedStrength)
    const timedWorkoutExercise = {
      ...workoutExercise,
      exerciseId: timedStrength.id,
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
    }
    setRows = [makeSet({ id: 'round-1', durationS: 28 })]
    const user = userEvent.setup()
    renderCard({ we: timedWorkoutExercise })

    expect(screen.getByText('1 of 3 rounds logged · 2 remaining')).toBeVisible()
    expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('30')

    await user.click(screen.getByRole('button', { name: 'Log Timed interval for Plank' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(
        timedWorkoutExercise.id,
        expect.objectContaining({ durationS: 30 }),
      )
      expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('30')
    })
  })

  it('carries authored duration and rest schedules across timed rounds', async () => {
    mocks.getExercise.mockReturnValue(timedStrength)
    const timedWorkoutExercise = {
      ...workoutExercise,
      exerciseId: timedStrength.id,
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      roundDurationsS: [30, 45, 60],
      roundRestSeconds: [15, 20, 25],
    }
    setRows = [makeSet({ id: 'round-1', durationS: 28 })]
    const onSetLogged = vi.fn()
    const user = userEvent.setup()
    renderCard({ we: timedWorkoutExercise, onSetLogged })

    expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('45')
    expect(screen.getByText(/target 45s/)).toBeVisible()

    fireEvent.change(screen.getByLabelText('Duration for Plank in seconds'), { target: { value: '38' } })

    await user.click(screen.getByRole('button', { name: 'Log Timed interval for Plank' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledWith(
        timedWorkoutExercise.id,
        expect.objectContaining({ durationS: 38 }),
      )
      expect(onSetLogged).toHaveBeenCalledWith(20)
      expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('60')
      expect(screen.getByText(/target 45s/)).toBeVisible()
    })
  })

  it('uses actual duration while advancing scheduled targets and rest for every round', async () => {
    mocks.getExercise.mockReturnValue(timedStrength)
    const timedWorkoutExercise = {
      ...workoutExercise,
      exerciseId: timedStrength.id,
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
      roundDurationsS: [30, 45, 60],
      roundRestSeconds: [15, 20, 25],
    }
    const onSetLogged = vi.fn()
    const onNext = vi.fn()
    mocks.logSet.mockImplementation(async (_workoutExerciseId, input) => {
      const setIndex = setRows.length
      const id = `round-${setIndex + 1}`
      setRows = [...setRows, makeSet({ id, setIndex, durationS: input.durationS })]
      return id
    })
    const user = userEvent.setup()
    const view = renderCard({ we: timedWorkoutExercise, onSetLogged, onNext, isLast: false })

    expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('30')
    expect(screen.getByText(/target 30s/)).toBeVisible()

    fireEvent.change(screen.getByLabelText('Duration for Plank in seconds'), { target: { value: '22' } })
    await user.click(screen.getByRole('button', { name: 'Log Timed interval for Plank' }))
    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenNthCalledWith(
        1,
        timedWorkoutExercise.id,
        expect.objectContaining({ durationS: 22 }),
      )
      expect(onSetLogged).toHaveBeenNthCalledWith(1, 15)
    })

    view.rerender(cardElement({ we: timedWorkoutExercise, onSetLogged, onNext, isLast: false }))
    expect(screen.getByText('1 of 3 rounds logged · 2 remaining')).toBeVisible()
    expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('45')
    expect(screen.getByText(/target 45s/)).toBeVisible()

    fireEvent.change(screen.getByLabelText('Duration for Plank in seconds'), { target: { value: '39' } })
    await user.click(screen.getByRole('button', { name: 'Log Timed interval for Plank' }))
    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenNthCalledWith(
        2,
        timedWorkoutExercise.id,
        expect.objectContaining({ durationS: 39 }),
      )
      expect(onSetLogged).toHaveBeenNthCalledWith(2, 20)
    })

    view.rerender(cardElement({ we: timedWorkoutExercise, onSetLogged, onNext, isLast: false }))
    expect(screen.getByText('2 of 3 rounds logged · 1 remaining')).toBeVisible()
    expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('60')
    expect(screen.getByText(/target 60s/)).toBeVisible()

    fireEvent.change(screen.getByLabelText('Duration for Plank in seconds'), { target: { value: '54' } })
    await user.click(screen.getByRole('button', { name: 'Log Timed interval for Plank' }))
    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenNthCalledWith(
        3,
        timedWorkoutExercise.id,
        expect.objectContaining({ durationS: 54 }),
      )
      expect(onSetLogged).toHaveBeenNthCalledWith(3, 25)
      expect(onNext).toHaveBeenCalledOnce()
    })

    view.rerender(cardElement({ we: timedWorkoutExercise, onSetLogged, onNext, isLast: false }))
    expect(screen.getByText('3 of 3 rounds logged · 0 remaining')).toBeVisible()
    expect(onNext).toHaveBeenCalledOnce()
  })

  it('auto-advances guided activity after the final planned round', async () => {
    mocks.getExercise.mockReturnValue(timedStrength)
    const timedWorkoutExercise = {
      ...workoutExercise,
      exerciseId: timedStrength.id,
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 30,
    }
    setRows = [
      makeSet({ id: 'round-1', setIndex: 0, durationS: 30 }),
      makeSet({ id: 'round-2', setIndex: 1, durationS: 30 }),
    ]
    const onNext = vi.fn()
    const user = userEvent.setup()
    renderCard({ we: timedWorkoutExercise, onNext, isLast: false })

    await user.click(screen.getByRole('button', { name: 'Log Timed interval for Plank' }))

    await waitFor(() => {
      expect(mocks.logSet).toHaveBeenCalledOnce()
      expect(onNext).toHaveBeenCalledOnce()
    })
  })

  it('starts, pauses, resumes, completes, and resets the optional timer', () => {
    vi.useFakeTimers()
    renderCard()
    fireEvent.change(screen.getByLabelText('Duration for Treadmill in seconds'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start timer' }))
    expect(screen.getByText('0:10')).toBeVisible()

    act(() => vi.advanceTimersByTime(2_000))
    expect(screen.getByText('0:08')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Pause timer' }))
    expect(screen.getByRole('button', { name: 'Resume timer' })).toBeEnabled()
    act(() => vi.advanceTimersByTime(3_000))
    expect(screen.getByText('0:08')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Resume timer' }))
    expect(screen.getByRole('button', { name: 'Pause timer' })).toBeVisible()
    act(() => vi.advanceTimersByTime(7_000))
    expect(screen.getByText('0:01')).toBeVisible()
    act(() => vi.advanceTimersByTime(1_000))
    expect(screen.getByText('0:00')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Start timer' })).toBeVisible()

    fireEvent.change(screen.getByLabelText('Duration for Treadmill in seconds'), { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start timer' }))
    act(() => vi.advanceTimersByTime(1_000))
    fireEvent.click(screen.getByRole('button', { name: 'Reset timer' }))
    expect(screen.getByText('0:00')).toBeVisible()
  })

  it.each([
    ['blank', ''],
    ['zero', '0'],
    ['negative', '-1'],
  ])('rejects %s duration when starting the timer without saving activity', (_label, value) => {
    vi.useFakeTimers()
    renderCard()
    fireEvent.change(screen.getByLabelText('Duration for Treadmill in seconds'), { target: { value } })
    fireEvent.click(screen.getByRole('button', { name: 'Start timer' }))

    expect(screen.getByText('Enter a positive duration in seconds before starting the timer. No activity was saved.')).toBeVisible()
    expect(screen.getByText('0:00')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Start timer' })).toBeVisible()
    expect(mocks.logSet).not.toHaveBeenCalled()
  })

  it('catches up from a wall-clock deadline after timer callbacks are delayed', () => {
    vi.useFakeTimers()
    renderCard()
    fireEvent.change(screen.getByLabelText('Duration for Treadmill in seconds'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start timer' }))

    act(() => {
      vi.setSystemTime(Date.now() + 3_000)
      vi.advanceTimersByTime(1_000)
    })

    expect(screen.getByText('0:01')).toBeVisible()

    act(() => {
      vi.setSystemTime(Date.now() + 10_000)
      vi.advanceTimersByTime(1_000)
    })

    expect(screen.getByText('0:00')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Start timer' })).toBeVisible()
  })

  it('preserves the current round and previous rows when an activity save fails', async () => {
    setRows = [makeSet({ id: 'previous-round', durationS: 120, note: 'previous row' })]
    mocks.getExercise.mockReturnValue(timedStrength)
    const saveError = new Error('storage unavailable')
    mocks.logSet.mockRejectedValueOnce(saveError)
    const onSetLogged = vi.fn()
    const onNext = vi.fn()
    const timedWorkoutExercise = {
      ...workoutExercise,
      exerciseId: timedStrength.id,
      targetSets: 3,
      targetReps: null,
      targetWeightKg: null,
      targetDurationS: 45,
    }
    const user = userEvent.setup()
    renderCard({ we: timedWorkoutExercise, onSetLogged, onNext, isLast: false })

    fireEvent.change(screen.getByLabelText('Duration for Plank in seconds'), { target: { value: '31' } })
    await user.click(screen.getByRole('button', { name: 'Log Timed interval for Plank' }))

    await waitFor(() => {
      expect(mocks.reportError).toHaveBeenCalledWith(
        saveError,
        'Could not log activity',
        expect.objectContaining({ label: 'Retry' }),
      )
    })
    expect(screen.getByLabelText('Duration for Plank in seconds')).toHaveValue('31')
    expect(screen.getByDisplayValue('120')).toBeVisible()
    expect(screen.getByDisplayValue('previous row')).toBeVisible()
    expect(onSetLogged).not.toHaveBeenCalled()
    expect(onNext).not.toHaveBeenCalled()
  })

  it('copies and edits the last activity row', async () => {
    setRows = [makeSet({ note: 'same pace' })]
    renderCard()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Copy last' }))
    expect(screen.getByLabelText('Duration for Treadmill in seconds')).toHaveValue('120')
    expect(screen.getByLabelText('Distance for Treadmill in meters')).toHaveValue('1000')
    expect(screen.getByLabelText('Note for Treadmill activity')).toHaveValue('same pace')

    fireEvent.blur(screen.getByLabelText('Duration for Treadmill set 1'), { target: { value: '180' } })
    await waitFor(() => {
      expect(mocks.updateSet).toHaveBeenCalledWith('set-1', { durationS: 180 })
    })

    fireEvent.change(screen.getByLabelText('Note for Treadmill set 1'), { target: { value: '  kept cadence  ' } })
    fireEvent.blur(screen.getByLabelText('Note for Treadmill set 1'))
    await waitFor(() => {
      expect(mocks.updateSet).toHaveBeenCalledWith('set-1', { note: 'kept cadence' })
    })
  })

  it('keeps guided previous/next navigation available', async () => {
    const onPrevious = vi.fn()
    const onNext = vi.fn()
    const user = userEvent.setup()
    renderCard({ onPrevious, onNext, isFirst: false, isLast: true })

    await user.click(screen.getByRole('button', { name: '← Previous exercise' }))
    expect(onPrevious).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Next exercise →' })).toBeDisabled()
  })

  /*
   * The refusal message is the ONLY signal that a press logged nothing. Existing tests pin that it
   * is VISIBLE; these pin that it is ANNOUNCED and that it does not outlive the problem.
   *
   * Both entry points into the card - logging a round and starting the timer - refuse an empty
   * duration through this one surface, so both are checked. A message that is drawn but not
   * announced makes a press that did nothing indistinguishable from one that worked.
   */
  it('announces the refusal when logging without a duration', async () => {
    mocks.getExercise.mockReturnValue(stretching)
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByRole('button', { name: 'Log Timed for Hamstring Stretch' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a positive duration before logging this activity. No activity was saved.',
    )
    expect(mocks.logSet).not.toHaveBeenCalled()
  })

  it('announces the refusal when the timer is started without a duration', async () => {
    mocks.getExercise.mockReturnValue(stretching)
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByRole('button', { name: 'Start timer' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a positive duration in seconds before starting the timer. No activity was saved.',
    )
  })

  it('does not leave the refusal on screen once the round is logged', async () => {
    mocks.getExercise.mockReturnValue(stretching)
    const user = userEvent.setup()
    renderCard()

    await user.click(screen.getByRole('button', { name: 'Log Timed for Hamstring Stretch' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Duration for Hamstring Stretch in seconds'), '45')
    await user.click(screen.getByRole('button', { name: 'Log Timed for Hamstring Stretch' }))

    /*
     * "No activity was saved" left on screen after a save that DID happen is worse than no message:
     * it tells the lifter to log the round again.
     *
     * Two layers clear it - `clearError()` on the duration input's change, and `setError(null)` in
     * `add()` - and they are REDUNDANT. Removing either alone leaves this green; it takes stripping
     * both to redden it (verified). So do not read a green run after a single-layer change as this
     * test failing to bite.
     */
    await waitFor(() => expect(mocks.logSet).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

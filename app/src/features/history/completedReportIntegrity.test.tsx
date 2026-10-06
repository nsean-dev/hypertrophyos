// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, DEFAULT_SETTINGS } from '../../db/db'
import {
  addExerciseToWorkout, completeWorkout, createWorkout, logGroupedSet, logSet,
  updateSet, updateSetSegment,
} from '../../db/operations'
import { buildEnhancedWorkoutReport, enhancedReportToText } from '../../lib/workoutReport'
import WorkoutDetail from './WorkoutDetail'

describe('completed report source integrity', () => {
  beforeEach(async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-06T12:00:00Z'))
    await db.delete()
    await db.open()
    await db.settings.put({ ...DEFAULT_SETTINGS, units: 'kg' })
  })
  afterEach(async () => {
    cleanup()
    vi.restoreAllMocks()
    await db.delete()
  })

  async function showReport(workoutId: string) {
    render(<MemoryRouter initialEntries={[`/log/${workoutId}`]}>
      <Routes><Route path="/log/:workoutId" element={<WorkoutDetail />} /></Routes>
    </MemoryRouter>)
    return screen.findByRole('region', { name: 'Post-workout report' })
  }

  it('refreshes displayed and copied volume after editing an existing set', async () => {
    const workoutId = await createWorkout('Reactive report')
    const slotId = await addExerciseToWorkout(workoutId, 'Barbell_Bench_Press_-_Medium_Grip')
    const setId = await logSet(slotId, { reps: 8, weightKg: 60 })
    await completeWorkout(workoutId)
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const region = await showReport(workoutId)
    expect(within(region).getByText('480 kg', { exact: true })).toBeVisible()

    await act(async () => { await updateSet(setId, { weightKg: 100 }) })

    await waitFor(() => expect(within(region).getByText('800 kg', { exact: true })).toBeVisible())
    fireEvent.click(screen.getByRole('button', { name: 'Copy report' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce())
    expect(writeText.mock.calls[0][0]).toContain('100 kg')
    expect(writeText.mock.calls[0][0]).toContain('800 kg')
  })

  it('refreshes report volume when a grouped child changes without adding a row', async () => {
    const workoutId = await createWorkout('Reactive grouped report')
    const slotId = await addExerciseToWorkout(workoutId, 'Barbell_Bench_Press_-_Medium_Grip')
    const setId = await logGroupedSet(slotId, { reps: 8, weightKg: 60, setType: 'drop' }, [{ reps: 5, weightKg: 40 }])
    await completeWorkout(workoutId)
    const region = await showReport(workoutId)
    expect(within(region).getByText('680 kg', { exact: true })).toBeVisible()
    const [child] = await db.exerciseSetSegments.where({ exerciseSetId: setId }).toArray()

    await act(async () => { await updateSetSegment(child.id, { weightKg: 60 }) })

    await waitFor(() => expect(within(region).getByText('780 kg', { exact: true })).toBeVisible())
  })

  it('carries actual activity duration and cardio measurements into shared text', async () => {
    const workoutId = await createWorkout('Activity report')
    const slotId = await addExerciseToWorkout(workoutId, 'Bicycling')
    await logSet(slotId, { durationS: 137, distanceM: 1234, incline: 2, resistance: 3 })
    await completeWorkout(workoutId)

    const report = await buildEnhancedWorkoutReport(workoutId)

    expect(report.exercises[0].sets[0]).toMatchObject({ durationS: 137, distanceM: 1234, incline: 2, resistance: 3 })
    const text = enhancedReportToText(report)
    expect(text).toContain('2:17')
    expect(text).toContain('1234 m')
    expect(text).toContain('Incline 2%')
    expect(text).toContain('Resistance 3')
    expect(text).not.toContain('1. - · Timed')
  })
})

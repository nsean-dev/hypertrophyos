// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, DEFAULT_SETTINGS } from '../../db/db'
import { getExercise } from '../../db/content'
import { addExerciseToWorkout, createWorkout, importWorkoutCsv } from '../../db/operations'
import { CSV_HEADER } from '../../lib/csv'
import ActiveWorkout from './ActiveWorkout'
import ActivityLogCard from './ActivityLogCard'

const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })

describe('activity logging integrity with IndexedDB', () => {
  beforeEach(async () => {
    localStorage.clear()
    await db.delete()
    await db.open()
    await db.settings.put({ ...DEFAULT_SETTINGS, units: 'kg' })
  })
  afterEach(async () => {
    cleanup()
    vi.restoreAllMocks()
    await db.delete()
  })

  async function renderCard() {
    const workoutId = await createWorkout('Activity integrity')
    const slotId = await addExerciseToWorkout(workoutId, 'Bicycling')
    const we = (await db.workoutExercises.get(slotId))!
    const onSetLogged = vi.fn()
    render(<MemoryRouter><ActivityLogCard we={we} onSetLogged={onSetLogged} /></MemoryRouter>)
    await settle()
    fireEvent.change(screen.getByLabelText('Duration for Bicycling in seconds'), { target: { value: '60' } })
    return { slotId, onSetLogged }
  }

  it('persists one activity and starts rest once for a rapid double tap', async () => {
    const { slotId, onSetLogged } = await renderCard()
    const submit = screen.getByRole('button', { name: 'Log Cardio for Bicycling' })
    fireEvent.click(submit)
    fireEvent.click(submit)
    await waitFor(() => expect(onSetLogged).toHaveBeenCalled())
    await settle()

    expect(onSetLogged).toHaveBeenCalledTimes(1)
    expect(await db.exerciseSets.where({ workoutExerciseId: slotId }).toArray())
      .toEqual([expect.objectContaining({ durationS: 60, setIndex: 0 })])
  })

  it('retains the draft and allows retry after a failed save', async () => {
    const { slotId, onSetLogged } = await renderCard()
    vi.spyOn(db.exerciseSets, 'add').mockRejectedValueOnce(new Error('Activity write failed'))
    fireEvent.click(screen.getByRole('button', { name: 'Log Cardio for Bicycling' }))
    await settle()

    expect(screen.getByLabelText('Duration for Bicycling in seconds')).toHaveValue('60')
    expect(onSetLogged).not.toHaveBeenCalled()
    expect(await db.exerciseSets.count()).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Log Cardio for Bicycling' }))
    await waitFor(() => expect(onSetLogged).toHaveBeenCalledTimes(1))
    expect(await db.exerciseSets.where({ workoutExerciseId: slotId }).count()).toBe(1)
  })

  it('preserves a cardio draft while grouping two other exercises', async () => {
    const bench = 'Barbell_Bench_Press_-_Medium_Grip'
    const squat = 'Barbell_Squat'
    const workoutId = await createWorkout('Unrelated grouping')
    await addExerciseToWorkout(workoutId, bench)
    await addExerciseToWorkout(workoutId, squat)
    await addExerciseToWorkout(workoutId, 'Bicycling')
    await act(async () => {
      render(<MemoryRouter initialEntries={[`/workout/${workoutId}`]}>
        <Routes><Route path="/workout/:workoutId" element={<ActiveWorkout />} /></Routes>
      </MemoryRouter>)
      await new Promise(resolve => setTimeout(resolve, 50))
    })
    await screen.findByLabelText('Duration for Bicycling in seconds')
    await settle()
    fireEvent.change(screen.getByLabelText('Duration for Bicycling in seconds'), { target: { value: '137' } })
    fireEvent.change(screen.getByLabelText('Distance for Bicycling in meters'), { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Edit supersets' }))
    for (const id of [bench, squat]) {
      fireEvent.click(screen.getByRole('button', { name: `Select ${getExercise(id)!.name} for superset` }))
    }
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Group selected exercises' }))
      await new Promise(resolve => setTimeout(resolve, 50))
    })
    await screen.findByText('Superset S1 created.')
    await settle()

    expect(screen.getByLabelText('Duration for Bicycling in seconds')).toHaveValue('137')
    expect(screen.getByLabelText('Distance for Bicycling in meters')).toHaveValue('1234')
    expect(await db.exerciseSets.count()).toBe(0)
  })

  it('preserves a long imported duration on an unchanged blur', async () => {
    await importWorkoutCsv(`${CSV_HEADER}\n2026-10-05T12:00:00Z,Bicycling,0,0,100000,1234,2,3,false,,1,0,timed,\n`)
    const [set] = await db.exerciseSets.toArray()
    const we = (await db.workoutExercises.get(set.workoutExerciseId))!
    render(<MemoryRouter><ActivityLogCard we={we} onSetLogged={vi.fn()} /></MemoryRouter>)
    const duration = await screen.findByLabelText('Duration for Bicycling set 1')
    expect(duration).toHaveValue('100000')
    fireEvent.focus(duration)
    fireEvent.blur(duration)
    await settle()

    expect((await db.exerciseSets.get(set.id))!.durationS).toBe(100_000)
  })
})

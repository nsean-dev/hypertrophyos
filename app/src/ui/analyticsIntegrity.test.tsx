// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, DEFAULT_PLAN, DEFAULT_SETTINGS } from '../db/db'
import { hydrateCustomExercises } from '../db/content'
import { addExerciseToWorkout, createCustomExercise, createWorkout, logSet } from '../db/operations'
import { useRecoverySnapshot, useWeeklyTargetHistory, useWeeklyTargets } from './hooks'

describe('mounted analytics source and clock integrity', () => {
  let now: number
  beforeEach(async () => {
    now = new Date(2026, 9, 4, 23, 59).getTime()
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    hydrateCustomExercises([])
    await db.delete()
    await db.open()
    await db.settings.put(DEFAULT_SETTINGS)
    await db.planConfig.put(DEFAULT_PLAN)
  })
  afterEach(async () => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    await db.delete()
    hydrateCustomExercises([])
  })

  async function seed(exerciseId = 'Barbell_Bench_Press_-_Medium_Grip', loggedAt = now) {
    const workoutId = await createWorkout('Analytics integrity')
    const slotId = await addExerciseToWorkout(workoutId, exerciseId)
    await logSet(slotId, { reps: 8, weightKg: 60, loggedAt })
  }

  it('refreshes recovery and the current week on foreground without a database write', async () => {
    await seed()
    const initial = now
    const { result } = renderHook(() => ({ recovery: useRecoverySnapshot(), targets: useWeeklyTargets() }))
    await waitFor(() => {
      expect(result.current.recovery?.asOf).toBe(initial)
      expect(result.current.targets?.muscles.find(m => m.muscleGroupId === 1)?.completed).toBe(1)
    })

    act(() => {
      now += 86_400_000
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
    })

    await waitFor(() => {
      expect(result.current.recovery?.asOf).toBe(now)
      expect(result.current.targets?.muscles.find(m => m.muscleGroupId === 1)?.completed).toBe(0)
    })
  })

  it('refreshes mounted recovery on the minute clock without a database write', async () => {
    const intervals = vi.spyOn(window, 'setInterval')
    await seed()
    const initial = now
    const { result } = renderHook(() => useRecoverySnapshot())
    await waitFor(() => expect(result.current?.asOf).toBe(initial))

    const tick = intervals.mock.calls.find(([, delay]) => delay === 60_000)?.[0]
    expect(tick).toBeTypeOf('function')
    act(() => { now += 61_000; (tick as () => void)() })

    await waitFor(() => expect(result.current?.asOf).toBe(now))
  })

  it('includes future sets when they become eligible while the view stays mounted', async () => {
    const intervals = vi.spyOn(window, 'setInterval')
    await seed('Barbell_Bench_Press_-_Medium_Grip', now + 120_000)
    const { result } = renderHook(() => useWeeklyTargets())
    await waitFor(() => expect(result.current?.muscles.find(m => m.muscleGroupId === 1)?.completed).toBe(0))

    const tick = intervals.mock.calls.find(([, delay]) => delay === 60_000)?.[0]
    expect(tick).toBeTypeOf('function')
    act(() => { now += 180_000; (tick as () => void)() })

    await waitFor(() => expect(result.current?.muscles.find(m => m.muscleGroupId === 1)?.completed).toBe(1))
  })

  it('recomputes targets after another context hydrates an edited custom muscle mapping', async () => {
    const exerciseId = await createCustomExercise({
      name: 'Reactive custom press', level: 'beginner', category: 'strength',
      equipment: 'dumbbell', mechanic: 'compound', primaryMuscleGroupId: 1,
    })
    await seed(exerciseId)
    const { result } = renderHook(() => useWeeklyTargets())
    await waitFor(() => expect(result.current?.muscles.find(m => m.muscleGroupId === 1)?.completed).toBe(1))

    await act(async () => {
      const source = (await db.customExercises.get(exerciseId))!
      await db.customExercises.put({ ...source, muscles: source.muscles.map(m => ({ ...m, muscleGroupId: 4 })) })
      hydrateCustomExercises(await db.customExercises.toArray())
    })

    await waitFor(() => {
      expect(result.current?.muscles.find(m => m.muscleGroupId === 1)?.completed).toBe(0)
      expect(result.current?.muscles.find(m => m.muscleGroupId === 4)?.completed).toBe(1)
    })
  })

  it.each([
    { season: 'spring', month: 2, day: 9, oldMonth: 2, oldDay: 2 },
    { season: 'fall', month: 10, day: 2, oldMonth: 9, oldDay: 26 },
  ])('reads the first hour of the oldest local week across $season DST', async ({ month, day, oldMonth, oldDay }) => {
    now = new Date(2026, month, day, 12).getTime()
    await seed('Barbell_Bench_Press_-_Medium_Grip', new Date(2026, oldMonth, oldDay, 0, 30).getTime())
    const { result } = renderHook(() => useWeeklyTargetHistory(2))

    await waitFor(() => expect(result.current).toHaveLength(2))
    expect(result.current![1].weekStart).toBe(new Date(2026, oldMonth, oldDay).getTime())
    expect(result.current![1].completed).toBeGreaterThan(0)
  })
})

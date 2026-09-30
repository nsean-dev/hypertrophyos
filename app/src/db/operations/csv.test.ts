import { beforeEach,describe,expect,it,vi } from 'vitest'

const { idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
buildImportRecords
} from '../operations'
import { KNOWN,FAKE,row,session } from './testing/fixtures'

describe('buildImportRecords', () => {
  it('skips a session where every exercise is unmatched (no ghost workout)', () => {
    const r = buildImportRecords([
      session([{ name: FAKE, rows: [row({ exercise: FAKE })] }]),
    ])
    expect(r.workouts).toHaveLength(0)
    expect(r.workoutExercises).toHaveLength(0)
    expect(r.exerciseSets).toHaveLength(0)
    expect(r.unmatched).toContain(FAKE)
  })

  it('creates a workout from matched exercises only, with contiguous order', () => {
    const r = buildImportRecords([
      session([
        { name: KNOWN, rows: [row(), row()] },
        { name: FAKE, rows: [row({ exercise: FAKE })] },
      ]),
    ])
    expect(r.workouts).toHaveLength(1)
    expect(r.workoutExercises).toHaveLength(1) // unmatched dropped
    expect(r.workoutExercises[0].orderIndex).toBe(0)
    expect(r.workoutExercises[0].progressionAction).toBeNull()
    expect(r.workoutExercises[0].progressionReasons).toEqual([])
    expect(r.exerciseSets).toHaveLength(2)
    expect(r.unmatched).toContain(FAKE)
  })

  it('re-sanitizes numeric fields at the DB boundary (negative/NaN/zero-multiplier)', () => {
    const r = buildImportRecords([
      session([
        {
          name: KNOWN,
          rows: [row({ reps: -5, weightKg: NaN as unknown as number, multiplier: 0, partialReps: 2.6, note: '  set cue  ' })],
        },
      ]),
    ])
    const s = r.exerciseSets[0]
    expect(s.reps).toBeNull() // negative -> null
    expect(s.weightKg).toBeNull() // NaN -> null
    expect(s.multiplier).toBe(1) // 0 -> 1
    expect(s.note).toBe('set cue') // whitespace-only edges are removed at import
    expect(s.partialReps).toBe(3) // partial reps are stored as a whole count
    expect(s.rir).toBeNull()
    expect(s.hitFailure).toBe(false)
  })

  it('preserves a valid unilateral side through imported atomic rows and drops unsupported values', () => {
    const right = buildImportRecords([
      session([{ name: KNOWN, rows: [row({ side: 'right' })] }]),
    ])
    expect(right.exerciseSets[0].side).toBe('right')

    const invalid = buildImportRecords([
      session([{ name: KNOWN, rows: [row({ side: 'middle' as never })] }]),
    ])
    expect(invalid.exerciseSets[0].side).toBeNull()
  })
})

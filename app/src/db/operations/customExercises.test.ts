import { beforeEach,describe,expect,it,vi } from 'vitest'

const { idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
assertCustomExerciseNamesAvailable
} from '../operations'
import { buildCustomExerciseRecord } from '../../lib/customExercise'


describe('custom exercise name matching', () => {
  it('allows unique aliases and rejects canonical or bundled-name collisions', () => {
    const unique = buildCustomExerciseRecord(
      {
        name: 'Personal Landmine Press',
        aliases: ['My Landmine Press'],
        level: 'intermediate',
        mechanic: 'compound',
        primaryMuscleGroupId: 2,
      },
      'custom_personal_landmine_press',
    )
    expect(() => assertCustomExerciseNamesAvailable(unique)).not.toThrow()

    const bundledAlias = buildCustomExerciseRecord(
      {
        name: 'Personal Push Variation',
        aliases: ['Pushups'],
        level: 'beginner',
        mechanic: 'compound',
        primaryMuscleGroupId: 1,
      },
      'custom_personal_push_variation',
    )
    expect(() => assertCustomExerciseNamesAvailable(bundledAlias)).toThrow(/alternate name/i)

    const bundledCanonical = { ...bundledAlias, name: 'Pushups', aliases: [] }
    expect(() => assertCustomExerciseNamesAvailable(bundledCanonical)).toThrow(/name already exists/i)
  })
})

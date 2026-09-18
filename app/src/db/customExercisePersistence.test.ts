// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { hydrateCustomExercises } from './content'
import { createCustomExercise, updateCustomExercise } from './operations'
import type { CustomExerciseInput } from '../lib/customExercise'

const input: CustomExerciseInput = {
  name: 'Personal Concurrent Press',
  aliases: ['My Concurrent Press'],
  level: 'intermediate',
  mechanic: 'compound',
  primaryMuscleGroupId: 2,
}

describe('custom exercise persistence boundaries', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
    hydrateCustomExercises([])
  })

  afterEach(async () => {
    await db.delete()
    hydrateCustomExercises([])
  })

  it('rejects a persisted name even when the local content cache is stale', async () => {
    const persistedId = 'custom_persisted_press'
    const firstId = await createCustomExercise({ ...input, name: 'Persisted Press' })
    expect(firstId).toBeTruthy()
    await db.customExercises.put({
      ...(await db.customExercises.get(firstId))!,
      id: persistedId,
      name: 'Persisted Alias Target',
      aliases: ['Persisted Alias'],
    })
    await db.customExercises.delete(firstId)
    hydrateCustomExercises([])

    await expect(createCustomExercise({ ...input, name: 'New Exercise', aliases: ['Persisted Alias'] }))
      .rejects.toThrow(/alternate name/i)
    expect(await db.customExercises.get(persistedId)).toMatchObject({ name: 'Persisted Alias Target' })
  })

  it('serializes concurrent creates so only one canonical name can commit', async () => {
    const results = await Promise.allSettled([
      createCustomExercise(input),
      createCustomExercise(input),
    ])

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
    expect(await db.customExercises.count()).toBe(1)
    const rejection = results.find((result) => result.status === 'rejected')
    expect(rejection).toMatchObject({ reason: expect.objectContaining({ message: expect.stringMatching(/name already exists/i) }) })
  })

  it('checks persisted aliases inside the update transaction', async () => {
    const firstId = await createCustomExercise({ ...input, name: 'First Custom Press' })
    const secondId = await createCustomExercise({ ...input, name: 'Second Custom Press', aliases: ['Second Alias'] })
    hydrateCustomExercises([])

    await expect(updateCustomExercise(firstId, { ...input, name: 'First Renamed', aliases: ['Second Alias'] }))
      .rejects.toThrow(/alternate name/i)
    expect(await db.customExercises.get(firstId)).toMatchObject({ name: 'First Custom Press' })
    expect(await db.customExercises.get(secondId)).toMatchObject({ name: 'Second Custom Press' })
  })
})

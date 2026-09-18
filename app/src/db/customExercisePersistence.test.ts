// @vitest-environment node

import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { hydrateCustomExercises } from './content'
import { buildCustomExerciseRecord } from '../lib/customExercise'
import { createCustomExercise, importWorkoutTemplateJson, updateCustomExercise } from './operations'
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

  it('rejects persisted alias collisions during portable import before writing the pack', async () => {
    await createCustomExercise({ ...input, name: 'Existing Local Press', aliases: ['Portable Collision Alias'] })
    hydrateCustomExercises([])
    const imported = buildCustomExerciseRecord(
      { ...input, name: 'Imported Portable Press', aliases: ['Portable Collision Alias'] },
      'custom_portable_source',
    )
    const text = JSON.stringify({
      app: 'HypertrophyOS',
      kind: 'workout_template',
      version: 1,
      exportedAt: 1,
      data: {
        template: {
          id: 'wt_portable_collision',
          name: 'Portable collision template',
          notes: null,
          source: 'manual',
          sourceWorkoutId: null,
          programId: null,
          programOrderIndex: null,
          programRevision: null,
          isRestDay: false,
          createdAt: 1,
          updatedAt: 1,
        },
        templateExercises: [{
          id: 'te_portable_collision',
          templateId: 'wt_portable_collision',
          exerciseId: imported.id,
          orderIndex: 0,
          isFocus: false,
          supersetGroup: null,
          targetSets: 3,
          targetReps: 8,
          targetWeightKg: 40,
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
          createdAt: 1,
          updatedAt: 1,
        }],
        customExercises: [imported],
      },
    })

    await expect(importWorkoutTemplateJson(text)).rejects.toThrow(/alternate name/i)
    expect(await db.workoutTemplates.count()).toBe(0)
    expect(await db.templateExercises.count()).toBe(0)
    expect(await db.customExercises.count()).toBe(1)
    expect((await db.customExercises.toArray())[0]).toMatchObject({ name: 'Existing Local Press' })
  })
})

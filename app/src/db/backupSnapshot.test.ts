// @vitest-environment node

// Keep the real Dexie implementation: the operation-suite table mocks cannot model
// readonly transaction scope, cross-connection scheduling, or first-run writes.
import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, DEFAULT_PLAN, DEFAULT_SETTINGS, WorkoutDB } from './db'
import { EXERCISES, hydrateCustomExercises } from './content'
import {
  addExerciseToWorkout,
  createWorkout,
  exportHypertrophyOSBackup,
  logGroupedSet,
  parseHypertrophyOSBackupJson,
  restoreHypertrophyOSBackup,
} from './operations'
import type { PlanConfig, Settings } from '../types'

async function sourceRows() {
  return Promise.all(db.tables.map((table) => table.toArray()))
}

async function seedGroup() {
  await db.planConfig.put(DEFAULT_PLAN)
  const workoutId = await createWorkout('Snapshot fixture')
  const exercise = EXERCISES.find((candidate) => candidate.category === 'strength')!
  const slotId = await addExerciseToWorkout(workoutId, exercise.id)
  const parentId = await logGroupedSet(slotId, { setType: 'drop', reps: 8, weightKg: 40 }, [
    { reps: 6, weightKg: 30 },
    { reps: 4, weightKg: 20, restSeconds: 5 },
  ])
  return {
    parent: (await db.exerciseSets.get(parentId))!,
    children: await db.exerciseSetSegments.where({ exerciseSetId: parentId }).sortBy('segmentIndex'),
  }
}

describe('full backup snapshot with real Dexie transactions', () => {
  let peer: WorkoutDB | undefined

  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    peer?.close()
    peer = undefined
    await db.delete()
    hydrateCustomExercises([])
  })

  it('reads every source table in one readonly transaction and preserves the v9 shape', async () => {
    await seedGroup()
    const transaction = vi.spyOn(db.core, 'transaction')

    const exported = await exportHypertrophyOSBackup()

    expect(transaction).toHaveBeenCalledTimes(1)
    const [stores, mode] = transaction.mock.calls[0]
    expect(mode).toBe('readonly')
    expect([...stores].sort()).toEqual(db.tables.map((table) => table.name).sort())
    expect(stores).toHaveLength(16)
    expect(exported.endsWith('\n')).toBe(true)
    const backup = parseHypertrophyOSBackupJson(exported)
    expect(backup.version).toBe(9)
    expect(backup.data.exerciseSets).toHaveLength(1)
    expect(backup.data.exerciseSetSegments).toHaveLength(2)
  })

  it('exports defaults from an empty database without persisting any source rows', async () => {
    const before = await sourceRows()

    const backup = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())

    expect(backup.data.settings).toEqual(DEFAULT_SETTINGS)
    expect(backup.data.planConfig).toEqual(DEFAULT_PLAN)
    expect(await sourceRows()).toEqual(before)
    expect(before.every((rows) => rows.length === 0)).toBe(true)
  })

  it('restores the exported grouped source records losslessly through a real transaction', async () => {
    const group = await seedGroup()
    const exported = await exportHypertrophyOSBackup()
    const before = parseHypertrophyOSBackupJson(exported).data
    await db.exerciseSets.update(group.parent.id, { weightKg: 5 })
    await db.exerciseSetSegments.clear()

    const result = await restoreHypertrophyOSBackup(exported)

    expect(result).toMatchObject({ setsRestored: 1, setSegmentsRestored: 2 })
    expect(parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup()).data).toEqual(before)
  })

  it('keeps legacy singleton normalization without rewriting the stored records', async () => {
    await db.settings.put({
      id: 'singleton', units: 'lb', defaultRestSeconds: 9999, bodyweightKg: 81.5,
    } as Settings)
    await db.planConfig.put({ id: 'singleton', workoutsPerWeek: 3 } as PlanConfig)
    const before = await sourceRows()

    const backup = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())

    expect(backup.data.settings).toEqual({
      ...DEFAULT_SETTINGS, units: 'lb', defaultRestSeconds: 3600, bodyweightKg: 81.5,
    })
    expect(backup.data.planConfig).toEqual({ ...DEFAULT_PLAN, workoutsPerWeek: 3 })
    expect(await sourceRows()).toEqual(before)
  })

  it.each(['insert', 'delete'] as const)(
    'does not split a grouped-set %s from another connection across the exported tables',
    async (operation) => {
      const group = await seedGroup()
      if (operation === 'insert') {
        await db.transaction('rw', db.exerciseSets, db.exerciseSetSegments, async () => {
          await db.exerciseSetSegments.clear()
          await db.exerciseSets.clear()
        })
      }
      const before = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup()).data
      peer = new WorkoutDB(db.name)
      await peer.open()
      const peerDatabase = peer.backendDB()
      const original = db.core.transaction.bind(db.core)
      let concurrentWrite: Promise<void> | undefined

      const transaction = vi.spyOn(db.core, 'transaction').mockImplementation((stores, mode, options) => {
        const read = original(stores, mode, options)
        if (!concurrentWrite && mode === 'readonly' && stores.includes('exerciseSets')) {
          // Deterministically schedule the cross-tab writer after the parent read transaction
          // is created. Separate implicit reads would then see old parents but new children.
          // The IndexedDB implementation owns locking and commit order; no table results are mocked.
          const write = peerDatabase.transaction(['exerciseSets', 'exerciseSetSegments'], 'readwrite')
          concurrentWrite = new Promise<void>((resolve, reject) => {
            write.oncomplete = () => resolve()
            write.onabort = () => reject(write.error)
          })
          if (operation === 'insert') {
            write.objectStore('exerciseSets').put(group.parent)
            for (const child of group.children) write.objectStore('exerciseSetSegments').put(child)
          } else {
            for (const child of group.children) write.objectStore('exerciseSetSegments').delete(child.id)
            write.objectStore('exerciseSets').delete(group.parent.id)
          }
        }
        return read
      })

      const exported = await exportHypertrophyOSBackup()
      expect(concurrentWrite).toBeDefined()
      await concurrentWrite
      transaction.mockRestore()

      // Check raw records as well as link validation: missing child bouts can be silent data loss
      // even when the partial file still parses successfully.
      expect(JSON.parse(exported).data.exerciseSets).toEqual(before.exerciseSets)
      expect(JSON.parse(exported).data.exerciseSetSegments).toEqual(before.exerciseSetSegments)
      expect(parseHypertrophyOSBackupJson(exported).data).toEqual(before)
      const after = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup()).data
      expect(after.exerciseSets).toEqual(operation === 'insert' ? [group.parent] : [])
      expect(after.exerciseSetSegments).toEqual(operation === 'insert' ? group.children : [])
    },
  )

  it('rejects a failed table read instead of returning a partial file or changing source rows', async () => {
    await seedGroup()
    const before = await sourceRows()
    const failure = new Error('Injected snapshot read failure')
    const read = vi.spyOn(db.exerciseSetSegments, 'toArray').mockImplementation(
      () => Dexie.Promise.reject(failure),
    )

    await expect(exportHypertrophyOSBackup()).rejects.toBe(failure)

    read.mockRestore()
    expect(await sourceRows()).toEqual(before)
  })
})

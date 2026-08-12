import { describe, expect, it } from 'vitest'
import rawExercises from '../data/exercises.json'
import { EQUIPMENT } from './content'
import { EQUIPMENT_BACKFILL } from './equipmentBackfill'

interface SourceExercise {
  id: string
  equipment: string | null
}

const sourceById = new Map(
  (rawExercises as SourceExercise[]).map((exercise) => [exercise.id, exercise]),
)
const sourceEquipmentGapIds = (rawExercises as SourceExercise[])
  .filter((exercise) => exercise.equipment === null)
  .map((exercise) => exercise.id)

const bundledEquipmentVocabulary = new Set(
  (rawExercises as SourceExercise[])
    .map((exercise) => exercise.equipment)
    .filter((equipment): equipment is string => equipment != null && equipment.trim().length > 0),
)

function assertUniqueIds(label: string, ids: readonly string[]): void {
  const seen = new Set<string>()
  for (const id of ids) {
    expect(seen.has(id), `${label} contains duplicate exercise id "${id}"`).toBe(false)
    seen.add(id)
  }
}

describe('equipment backfill invariants', () => {
  it('maps every curated id to a bundled row whose source equipment is missing', () => {
    const ids = Object.keys(EQUIPMENT_BACKFILL)
    expect(ids, 'EQUIPMENT_BACKFILL should cover the 77 source equipment gaps').toHaveLength(77)
    assertUniqueIds('EQUIPMENT_BACKFILL', ids)
    expect(
      [...ids].sort(),
      'EQUIPMENT_BACKFILL ids should exactly match bundled source equipment gaps',
    ).toEqual([...sourceEquipmentGapIds].sort())

    for (const id of ids) {
      const source = sourceById.get(id)
      expect(
        source,
        `EQUIPMENT_BACKFILL references missing bundled exercise id "${id}"`,
      ).toBeDefined()
      if (source === undefined) continue

      expect(
        source.equipment,
        `EQUIPMENT_BACKFILL id "${id}" must fill a missing source equipment value`,
      ).toBeNull()
    }
  })

  it('keeps mapped values non-empty and inside the equipment vocabulary', () => {
    for (const [id, equipment] of Object.entries(EQUIPMENT_BACKFILL)) {
      expect(
        typeof equipment,
        `EQUIPMENT_BACKFILL id "${id}" must have a string equipment value`,
      ).toBe('string')
      if (typeof equipment !== 'string') continue

      expect(
        equipment.trim().length,
        `EQUIPMENT_BACKFILL id "${id}" has an empty equipment value`,
      ).toBeGreaterThan(0)
      expect(
        bundledEquipmentVocabulary.has(equipment),
        `EQUIPMENT_BACKFILL id "${id}" has equipment "${equipment}" outside the bundled equipment vocabulary`,
      ).toBe(true)
      expect(
        EQUIPMENT,
        `EQUIPMENT_BACKFILL id "${id}" has equipment "${equipment}" missing from the current normalized equipment vocabulary`,
      ).toContain(equipment)
    }
  })

  it('preserves representative body-only mappings across movement types', () => {
    const representativeMappings: Record<string, string> = {
      Adductor_Groin: 'body only',
      'Decline_Push-Up': 'body only',
      Inverted_Row: 'body only',
      Split_Squats: 'body only',
      'Trail_Running_Walking': 'body only',
    }

    for (const [id, equipment] of Object.entries(representativeMappings)) {
      expect(
        EQUIPMENT_BACKFILL[id],
        `EQUIPMENT_BACKFILL representative id "${id}" should map to "${equipment}"`,
      ).toBe(equipment)
    }
  })
})

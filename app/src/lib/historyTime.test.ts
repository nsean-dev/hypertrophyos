import { describe, expect, it } from 'vitest'
import {
  filterRowsAt,
  filterSetsAt,
  filterTimestampedAt,
  isWorkoutVisibleAt,
  workoutReportAsOf,
} from './historyTime'

describe('history time boundaries', () => {
  it('includes missing and exact-boundary workout timestamps', () => {
    expect(isWorkoutVisibleAt({ startedAt: null, completedAt: null }, 10)).toBe(true)
    expect(isWorkoutVisibleAt({ startedAt: 10, completedAt: 10 }, 10)).toBe(true)
  })

  it('rejects either future workout timestamp', () => {
    expect(isWorkoutVisibleAt({ startedAt: 11, completedAt: 10 }, 10)).toBe(false)
    expect(isWorkoutVisibleAt({ startedAt: 10, completedAt: 11 }, 10)).toBe(false)
  })

  it('filters future set rows while retaining the exact boundary', () => {
    const sets = [{ id: 'past', loggedAt: 9 }, { id: 'boundary', loggedAt: 10 }, { id: 'future', loggedAt: 11 }]
    expect(filterSetsAt(sets, 10)).toEqual(sets.slice(0, 2))
  })

  it('applies the same inclusive boundary to other timestamped source rows', () => {
    const snapshots = [
      { id: 'past', loggedAt: 9, bodyweightKg: 80 },
      { id: 'boundary', loggedAt: 10, bodyweightKg: 81 },
      { id: 'future', loggedAt: 11, bodyweightKg: 99 },
    ]
    expect(filterRowsAt(snapshots, 10)).toEqual(snapshots.slice(0, 2))
  })

  it('rejects non-finite row and evaluation timestamps', () => {
    const rows = [
      { id: 'negative-infinity', loggedAt: Number.NEGATIVE_INFINITY },
      { id: 'nan', loggedAt: Number.NaN },
      { id: 'finite', loggedAt: 10 },
    ]

    expect(filterRowsAt(rows, 10)).toEqual([rows[2]])
    expect(filterRowsAt(rows, Number.NaN)).toEqual([])
    expect(isWorkoutVisibleAt({ startedAt: Number.NaN, completedAt: 10 }, 10)).toBe(false)
    expect(isWorkoutVisibleAt({ startedAt: 10, completedAt: Number.POSITIVE_INFINITY }, 10)).toBe(false)
    expect(isWorkoutVisibleAt({ startedAt: 10, completedAt: 10 }, Number.NaN)).toBe(false)
  })

  it('supports timestamp fields other than loggedAt', () => {
    const photos = [
      { id: 'past', takenAt: 9 },
      { id: 'boundary', takenAt: 10 },
      { id: 'future', takenAt: 11 },
    ]
    expect(filterTimestampedAt(photos, (photo) => photo.takenAt, 10)).toEqual(photos.slice(0, 2))
  })

  it('uses a completed workout timestamp as the report boundary and now for live rows', () => {
    expect(workoutReportAsOf({ completedAt: 10 }, 20)).toBe(10)
    expect(workoutReportAsOf({ completedAt: null }, 20)).toBe(20)
    expect(workoutReportAsOf({ completedAt: Number.NaN }, 20)).toBe(20)
    expect(workoutReportAsOf({ completedAt: Number.POSITIVE_INFINITY }, 20)).toBe(20)
  })
})

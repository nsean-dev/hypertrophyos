import { describe, expect, it } from 'vitest'
import {
  filterRowsAt,
  filterSetsAt,
  filterTimestampedAt,
  isWorkoutVisibleAt,
  workoutReportAsOf,
} from './historyTime'

describe('history time boundaries', () => {
  it.each([
    { label: 'both timestamps missing', workout: { startedAt: null, completedAt: null } },
    { label: 'only the start timestamp present', workout: { startedAt: 10, completedAt: null } },
    { label: 'only the completion timestamp present', workout: { startedAt: null, completedAt: 10 } },
    { label: 'both timestamps present', workout: { startedAt: 10, completedAt: 10 } },
  ])('keeps $label visible at the exact boundary', ({ workout }) => {
    expect(isWorkoutVisibleAt(workout, 10)).toBe(true)
  })

  it.each([
    { label: 'a future start with no completion', workout: { startedAt: 11, completedAt: null } },
    { label: 'a future completion with no start', workout: { startedAt: null, completedAt: 11 } },
    { label: 'a future start and exact completion', workout: { startedAt: 11, completedAt: 10 } },
    { label: 'an exact start and future completion', workout: { startedAt: 10, completedAt: 11 } },
  ])('hides $label from an as-of boundary', ({ workout }) => {
    expect(isWorkoutVisibleAt(workout, 10)).toBe(false)
  })

  it('accepts finite negative as-of timestamps and keeps their exact boundary inclusive', () => {
    expect(isWorkoutVisibleAt({ startedAt: -20, completedAt: -10 }, -10)).toBe(true)
    expect(isWorkoutVisibleAt({ startedAt: -9, completedAt: null }, -10)).toBe(false)
    expect(isWorkoutVisibleAt({ startedAt: null, completedAt: null }, -10)).toBe(true)
  })

  it('filters future set rows while retaining the exact boundary', () => {
    const sets = [{ id: 'past', loggedAt: 9 }, { id: 'boundary', loggedAt: 10 }, { id: 'future', loggedAt: 11 }]
    expect(filterSetsAt(sets, 10)).toEqual(sets.slice(0, 2))
  })

  it('keeps readonly source set rows unchanged while filtering them', () => {
    const sets = Object.freeze([
      { id: 'past', loggedAt: 9 },
      { id: 'boundary', loggedAt: 10 },
      { id: 'future', loggedAt: 11 },
    ])
    const before = sets.slice()

    const visible = filterSetsAt(sets, 10)

    expect(visible).toEqual(before.slice(0, 2))
    expect(visible).not.toBe(sets)
    expect(sets).toEqual(before)
  })

  it('applies the same inclusive boundary to other timestamped source rows', () => {
    const snapshots = [
      { id: 'past', loggedAt: 9, bodyweightKg: 80 },
      { id: 'boundary', loggedAt: 10, bodyweightKg: 81 },
      { id: 'future', loggedAt: 11, bodyweightKg: 99 },
    ]
    expect(filterRowsAt(snapshots, 10)).toEqual(snapshots.slice(0, 2))
  })

  it('rejects non-finite row timestamps without dropping valid negative rows', () => {
    const rows = [
      { id: 'negative-infinity', loggedAt: Number.NEGATIVE_INFINITY },
      { id: 'nan', loggedAt: Number.NaN },
      { id: 'negative', loggedAt: -10 },
      { id: 'finite', loggedAt: 10 },
      { id: 'positive-infinity', loggedAt: Number.POSITIVE_INFINITY },
    ]

    expect(filterRowsAt(rows, -10)).toEqual([rows[2]])
    expect(filterRowsAt(rows, 10)).toEqual([rows[2], rows[3]])
  })

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects invalid as-of timestamp %s for row and workout filters',
    (asOf) => {
      const rows = [{ id: 'row', loggedAt: 10 }]

      expect(filterRowsAt(rows, asOf)).toEqual([])
      expect(isWorkoutVisibleAt({ startedAt: null, completedAt: null }, asOf)).toBe(false)
    },
  )

  it('rejects non-finite authored timestamps even at a finite boundary', () => {
    expect(isWorkoutVisibleAt({ startedAt: Number.NaN, completedAt: 10 }, 10)).toBe(false)
    expect(isWorkoutVisibleAt({ startedAt: 10, completedAt: Number.POSITIVE_INFINITY }, 10)).toBe(false)
    expect(isWorkoutVisibleAt({ startedAt: Number.NEGATIVE_INFINITY, completedAt: 10 }, 10)).toBe(false)
  })

  it('supports timestamp fields other than loggedAt', () => {
    const photos = Object.freeze([
      { id: 'past', takenAt: 9 },
      { id: 'boundary', takenAt: 10 },
      { id: 'future', takenAt: 11 },
    ])
    const before = photos.slice()

    const visible = filterTimestampedAt(photos, (photo) => photo.takenAt, 10)

    expect(visible).toEqual(before.slice(0, 2))
    expect(visible).not.toBe(photos)
    expect(photos).toEqual(before)
  })

  it('uses completion time for completed reports and now for live reports', () => {
    const sets = [
      { id: 'before-completion', loggedAt: 9 },
      { id: 'at-completion', loggedAt: 10 },
      { id: 'after-completion', loggedAt: 15 },
      { id: 'at-now', loggedAt: 20 },
    ]

    const completedReportAt = workoutReportAsOf({ completedAt: 10 }, 20)
    const liveReportAt = workoutReportAsOf({ completedAt: null }, 20)

    expect(completedReportAt).toBe(10)
    expect(liveReportAt).toBe(20)
    expect(filterSetsAt(sets, completedReportAt)).toEqual(sets.slice(0, 2))
    expect(filterSetsAt(sets, liveReportAt)).toEqual(sets)
  })

  it('falls back to now for missing or invalid completion timestamps', () => {
    expect(workoutReportAsOf({ completedAt: null }, 20)).toBe(20)
    expect(workoutReportAsOf({ completedAt: Number.NaN }, 20)).toBe(20)
    expect(workoutReportAsOf({ completedAt: Number.NEGATIVE_INFINITY }, 20)).toBe(20)
    expect(workoutReportAsOf({ completedAt: Number.POSITIVE_INFINITY }, 20)).toBe(20)
  })
})

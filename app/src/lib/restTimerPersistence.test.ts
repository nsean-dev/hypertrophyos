import { describe, expect, it } from 'vitest'
import {
  clearRestTimer,
  interpretRestTimerRecord,
  loadRestTimer,
  MAX_ELAPSED_REPORT_SECONDS,
  REST_TIMER_STORAGE_KEY,
  saveRestTimer,
  type RestTimerStorage,
} from './restTimerPersistence'

const NOW = 1_760_000_000_000
const WORKOUT = 'w_1'

function memoryStorage(seed?: Record<string, string>): RestTimerStorage & { data: Record<string, string> } {
  const data: Record<string, string> = { ...seed }
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v
    },
    removeItem: (k) => {
      delete data[k]
    },
  }
}

describe('interpretRestTimerRecord', () => {
  it('restores a rest period still running after the app was killed', () => {
    const record = { deadlineMs: NOW + 45_000, totalSeconds: 90, workoutId: WORKOUT }
    expect(interpretRestTimerRecord(record, WORKOUT, NOW)).toEqual({
      status: 'running',
      remainingSeconds: 45,
      totalSeconds: 90,
    })
  })

  it('reports a rest period that finished while the app was terminated', () => {
    const record = { deadlineMs: NOW - 20_000, totalSeconds: 90, workoutId: WORKOUT }
    expect(interpretRestTimerRecord(record, WORKOUT, NOW)).toEqual({
      status: 'elapsed',
      agoSeconds: 20,
      totalSeconds: 90,
    })
  })

  // Scoping is the whole reason workoutId is stored: without it, yesterday's abandoned rest period
  // would resume inside today's session.
  it('ignores a record belonging to a different workout', () => {
    const record = { deadlineMs: NOW + 45_000, totalSeconds: 90, workoutId: 'w_other' }
    expect(interpretRestTimerRecord(record, WORKOUT, NOW)).toBeNull()
  })

  it('drops a rest period that finished too long ago to be news', () => {
    const stale = { deadlineMs: NOW - (MAX_ELAPSED_REPORT_SECONDS + 1) * 1000, totalSeconds: 90, workoutId: WORKOUT }
    expect(interpretRestTimerRecord(stale, WORKOUT, NOW)).toBeNull()

    const justInside = { deadlineMs: NOW - MAX_ELAPSED_REPORT_SECONDS * 1000, totalSeconds: 90, workoutId: WORKOUT }
    expect(interpretRestTimerRecord(justInside, WORKOUT, NOW)).toMatchObject({ status: 'elapsed' })
  })

  /*
   * If the device clock moves backwards (travel, DST, manual change) a stored deadline can appear
   * further out than the rest period ever was. Trusting it strands the user on a countdown longer
   * than any rest they configured, so it clamps.
   */
  it('clamps a deadline that exceeds the rest length after a backwards clock change', () => {
    const record = { deadlineMs: NOW + 10 * 60 * 1000, totalSeconds: 90, workoutId: WORKOUT }
    expect(interpretRestTimerRecord(record, WORKOUT, NOW)).toEqual({
      status: 'running',
      remainingSeconds: 90,
      totalSeconds: 90,
    })
  })

  it('uses the deliberately extended bound while preserving the restart prescription', () => {
    const record = { deadlineMs: NOW + 100_000, totalSeconds: 30, maxRemainingSeconds: 45, workoutId: WORKOUT }
    expect(interpretRestTimerRecord(record, WORKOUT, NOW)).toEqual({
      status: 'running', remainingSeconds: 45, totalSeconds: 30,
    })
    expect(interpretRestTimerRecord({ ...record, maxRemainingSeconds: -1 }, WORKOUT, NOW)).toBeNull()
  })

  it.each([
    ['null', null],
    ['a string', 'nope'],
    ['missing fields', { deadlineMs: NOW }],
    ['NaN deadline', { deadlineMs: Number.NaN, totalSeconds: 90, workoutId: WORKOUT }],
    ['zero length', { deadlineMs: NOW + 1000, totalSeconds: 0, workoutId: WORKOUT }],
    ['empty workout id', { deadlineMs: NOW + 1000, totalSeconds: 90, workoutId: '' }],
  ])('rejects malformed input: %s', (_label, value) => {
    expect(interpretRestTimerRecord(value, WORKOUT, NOW)).toBeNull()
  })
})

describe('storage round-trip', () => {
  it('saves and restores through storage', () => {
    const storage = memoryStorage()
    saveRestTimer({ deadlineMs: NOW + 30_000, totalSeconds: 60, workoutId: WORKOUT }, storage)
    expect(loadRestTimer(WORKOUT, NOW, storage)).toEqual({
      status: 'running',
      remainingSeconds: 30,
      totalSeconds: 60,
    })
    clearRestTimer(storage)
    expect(loadRestTimer(WORKOUT, NOW, storage)).toBeNull()
  })

  // A corrupt entry must not fail every launch from here on.
  it('discards a corrupt entry instead of failing forever', () => {
    const storage = memoryStorage({ [REST_TIMER_STORAGE_KEY]: '{not json' })
    expect(loadRestTimer(WORKOUT, NOW, storage)).toBeNull()
    expect(storage.data[REST_TIMER_STORAGE_KEY]).toBeUndefined()
  })

  // Safari private mode throws on Storage access; the timer must still work.
  it('survives storage that throws on every operation', () => {
    const hostile: RestTimerStorage = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    }
    expect(() => saveRestTimer({ deadlineMs: NOW, totalSeconds: 60, workoutId: WORKOUT }, hostile)).not.toThrow()
    expect(() => clearRestTimer(hostile)).not.toThrow()
    expect(loadRestTimer(WORKOUT, NOW, hostile)).toBeNull()
  })

  /*
   * A record can be perfectly valid JSON and still be junk - a write interrupted by the OS killing
   * the app mid-`setItem`, or a record left behind by an older build. Those parse, so they never
   * reach the corrupt-text path above; they are rejected on shape instead.
   *
   * The distinction that matters: a bad SHAPE can never become valid and is dropped, while a
   * well-formed record for ANOTHER workout is kept, because the lifter may go back to that workout
   * and expect their rest period to still be there.
   */
  const MALFORMED: Array<[string, unknown]> = [
    ['not an object', 42],
    ['null', null],
    ['missing every field', {}],
    ['missing the workout', { deadlineMs: NOW + 1000, totalSeconds: 90 }],
    ['an empty workout id', { deadlineMs: NOW + 1000, totalSeconds: 90, workoutId: '' }],
    ['a zero rest length', { deadlineMs: NOW + 1000, totalSeconds: 0, workoutId: WORKOUT }],
    ['a negative rest length', { deadlineMs: NOW + 1000, totalSeconds: -90, workoutId: WORKOUT }],
    ['a non-finite deadline', { deadlineMs: null, totalSeconds: 90, workoutId: WORKOUT }],
  ]

  it.each(MALFORMED)('restores nothing from a record with %s', (_label, record) => {
    const storage = memoryStorage({ [REST_TIMER_STORAGE_KEY]: JSON.stringify(record) })

    expect(loadRestTimer(WORKOUT, NOW, storage)).toBeNull()
    // Dropped, not left to be re-parsed on every launch for the life of the install.
    expect(storage.data[REST_TIMER_STORAGE_KEY]).toBeUndefined()
  })

  it('keeps another workout rest period instead of deleting it', () => {
    const other = { deadlineMs: NOW + 30_000, totalSeconds: 90, workoutId: 'w_other' }
    const storage = memoryStorage({ [REST_TIMER_STORAGE_KEY]: JSON.stringify(other) })

    expect(loadRestTimer(WORKOUT, NOW, storage)).toBeNull()
    /*
     * This is the guard on the shape-drop above: it must not become "delete anything that does not
     * restore". Switching workouts would then wipe a rest period that is still running.
     */
    expect(storage.data[REST_TIMER_STORAGE_KEY]).toBe(JSON.stringify(other))
  })
})

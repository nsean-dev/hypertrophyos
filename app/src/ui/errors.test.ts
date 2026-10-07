import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STATIC_FAILURE_COPY, formatErrorMessage, reportError, subscribeError, surface } from './errors'
import { newBoutDraft, parseBoutDraft } from '../lib/groupedSet'
import { WorkoutRequestBlockedError } from '../lib/workoutRequestError'

const platformMocks = vi.hoisted(() => ({ native: false }))

vi.mock('../lib/platform', () => ({ isNativeApp: () => platformMocks.native }))

describe('error surface helpers', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows actionable grouped-field guidance while keeping storage failures private', () => {
    let validationError: unknown
    try {
      parseBoutDraft({ ...newBoutDraft('myo'), reps: '2.5' }, 'kg', 'Bout 2')
    } catch (error) {
      validationError = error
    }
    expect(formatErrorMessage(validationError, 'Could not log set')).toBe(
      'Bout 2 reps must be a positive whole number. No saved data was changed. Try again.',
    )
    expect(formatErrorMessage(new Error('Private DB path /secret'), 'Could not save bout')).toBe(
      'That bout was not saved. Your existing group is unchanged; check the fields. Try again.',
    )
  })

  it('keeps exception detail in the console but renders safe actionable copy', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeError(listener)
    const error = new Error('IndexedDB rejected')

    try {
      reportError(error, 'Could not save set')
      reportError('plain rejection')

      expect(listener).toHaveBeenNthCalledWith(
        1,
        'That set edit was not saved. The previously saved set is unchanged. Try again.',
        undefined,
      )
      expect(listener).toHaveBeenNthCalledWith(
        2,
        'The app could not complete that action. Your last confirmed data remains on this device. Try again.',
        undefined,
      )
      expect(listener.mock.calls[1]?.[0]).not.toContain('plain rejection')
      expect(console.error).toHaveBeenNthCalledWith(
        1,
        '[HypertrophyOS]',
        'Could not save set',
        error,
      )
      expect(console.error).toHaveBeenNthCalledWith(2, '[HypertrophyOS]', '', 'plain rejection')
    } finally {
      unsubscribe()
    }
  })

  it('notifies active listeners and stops notifying removed listeners', () => {
    const first = vi.fn()
    const second = vi.fn()
    const unsubscribeFirst = subscribeError(first)
    const unsubscribeSecond = subscribeError(second)

    try {
      reportError('first report')
      unsubscribeFirst()
      reportError('second report')

      expect(first).toHaveBeenCalledTimes(1)
      expect(second).toHaveBeenNthCalledWith(
        1,
        'The app could not complete that action. Your last confirmed data remains on this device. Try again.',
        undefined,
      )
      expect(second).toHaveBeenNthCalledWith(
        2,
        'The app could not complete that action. Your last confirmed data remains on this device. Try again.',
        undefined,
      )
    } finally {
      unsubscribeFirst()
      unsubscribeSecond()
    }
  })

  it('surfaces rejected promises and resolves without rethrowing', async () => {
    const listener = vi.fn()
    const unsubscribe = subscribeError(listener)
    const error = new Error('Quota exceeded')

    try {
      const result = await surface(Promise.reject(error), 'Could not save set')

      expect(result).toBeUndefined()
      expect(listener).toHaveBeenCalledWith(
        'That set edit was not saved. The previously saved set is unchanged. Try again.',
        undefined,
      )
      expect(console.error).toHaveBeenCalledWith('[HypertrophyOS]', 'Could not save set', error)
    } finally {
      unsubscribe()
    }
  })

  it('distinguishes malformed files from storage failures during import and restore', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeError(listener)

    try {
      reportError(new Error('Backup file is not a HypertrophyOS file.'), 'Restore failed')
      reportError(new Error('QuotaExceededError: storage quota exceeded'), 'Restore failed')
      reportError(new Error('Program file is not valid JSON.'), 'Could not import program')

      expect(listener).toHaveBeenNthCalledWith(
        1,
        'This file is not a valid HypertrophyOS backup. Nothing was replaced. Choose a JSON backup exported by HypertrophyOS. Try again.',
        undefined,
      )
      expect(listener).toHaveBeenNthCalledWith(
        2,
        'The backup could not be restored because device storage rejected the write. Your existing data is still on this device; nothing was replaced. Free space and check device storage. Try again.',
        undefined,
      )
      expect(listener).toHaveBeenNthCalledWith(
        3,
        'This file is not a valid HypertrophyOS program file. Nothing was imported. Choose a program JSON export. Try again.',
        undefined,
      )
    } finally {
      unsubscribe()
    }
  })

  it('turns a lazy surface retry into an actionable toast action', async () => {
    const listener = vi.fn()
    const unsubscribe = subscribeError(listener)
    const error = new Error('QuotaExceededError')
    const operation = vi.fn<() => Promise<void>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined)

    try {
      await surface(operation(), 'Could not save set', operation)

      const action = listener.mock.calls[0]?.[1]
      expect(action).toEqual(expect.objectContaining({ label: 'Retry' }))
      action?.onClick()
      await vi.waitFor(() => expect(operation).toHaveBeenCalledTimes(2))
      expect(listener).toHaveBeenCalledTimes(1)
    } finally {
      unsubscribe()
    }
  })
})

/*
 * THE PROPERTY, NOT AN EXAMPLE.
 *
 * The user-facing string must never carry anything derived from the exception - no message, no
 * `name`, no stack frame, no file path. That holds today by construction: `err` reaches only the
 * boolean predicates (isStorageFailure, isFileReadFailure and the laterality check) and is never
 * interpolated. Construction is exactly the kind of property that survives until someone appends
 * `${err.message}` to "help debugging", so it is asserted here across every context the app can
 * raise rather than for one sampled context.
 */
describe('errors: no exception detail can reach the user', () => {
  const SECRET = 'zzTOPSECRETzz'
  const adversarial: Array<[string, unknown]> = [
    ['Error with a stack', (() => {
      const e = new Error(`quota exceeded ${SECRET}`)
      e.stack = `Error: ${SECRET}\n    at Object.write (/Users/someone/app/src/db/db.ts:42:11)`
      return e
    })()],
    ['DOMException-shaped', Object.assign(new Error(`transaction aborted ${SECRET}`), { name: 'QuotaExceededError' })],
    ['very long message', new Error(`${SECRET} `.repeat(400))],
    ['bare string', `storage failure ${SECRET}`],
    ['plain object', { message: SECRET, stack: SECRET }],
    ['null', null],
    ['number', 42],
    ['nested cause', Object.assign(new Error('outer'), { cause: new Error(SECRET) })],
  ]
  // Every context the app can pass, plus the generic and unknown paths.
  const contexts: Array<string | undefined> = [
    ...Object.keys(STATIC_FAILURE_COPY),
    'Import failed', 'Restore failed', 'Could not import template', 'Could not import program',
    'Could not enable offline mode', 'Unexpected error',
    'Exercise replaced for this workout, but the program day was not updated',
    'Could not do something never seen before',
    'A context with no known shape',
    undefined,
  ]

  it('never echoes the exception message, name, stack or file path', () => {
    for (const context of contexts) {
      for (const [label, err] of adversarial) {
        const msg = formatErrorMessage(err, context)
        const where = `context=${String(context)} err=${label}`
        expect(msg, where).not.toContain(SECRET)
        expect(msg, where).not.toMatch(/\bat\s+\w+\.\w+\s*\(/)   // stack frame
        expect(msg, where).not.toMatch(/\.(?:ts|tsx|js|mjs):\d+/) // file:line
        expect(msg, where).not.toContain('QuotaExceededError')    // exception class name
        expect(msg, where).not.toContain('/Users/')               // absolute path
      }
    }
  })

  it('stays short enough to read in a toast whatever the exception carried', () => {
    for (const context of contexts) {
      for (const [label, err] of adversarial) {
        const msg = formatErrorMessage(err, context)
        // Unbounded exception text is the failure this bounds; the longest shipped copy is ~230.
        expect(msg.length, `context=${String(context)} err=${label}`).toBeLessThan(400)
      }
    }
  })

  it('always tells the user what to do next, and names the action when there is one', () => {
    const action = { label: 'Retry', onClick: () => undefined }
    for (const context of contexts) {
      const plain = formatErrorMessage(new Error('boom'), context)
      expect(plain, `context=${String(context)}`).toMatch(/Try again\.$/)
      const withAction = formatErrorMessage(new Error('boom'), context, action)
      expect(withAction, `context=${String(context)}`).toMatch(/Tap Retry\.$/)
    }
  })
})

describe('native export error copy', () => {
  afterEach(() => {
    platformMocks.native = false
  })

  it('directs native exports to the iOS share sheet without browser download advice', () => {
    platformMocks.native = true
    const exportContexts = [
      'Could not export template',
      'Could not export PNG workout card',
      'Could not export workout card',
      'Could not export backup',
      'Could not export workout CSV',
      'Could not export program',
    ]

    for (const context of exportContexts) {
      const message = formatErrorMessage(new Error('native write failed'), context, {
        label: 'Retry',
        onClick: () => undefined,
      })
      expect(message, context).toContain('iOS share sheet')
      expect(message, context).toMatch(/Tap Retry\.$/)
      expect(message, context).not.toMatch(/browser|download/i)
    }
  })

  it('keeps the browser download hint in web exports', () => {
    expect(formatErrorMessage(new Error('write failed'), 'Could not export backup')).toBe(
      'The backup was not exported. Your local data is still on this device; check browser downloads. Try again.',
    )
  })
})

/*
 * A repo-wide guard, not a unit test.
 *
 * This exact defect was found and fixed TWICE on 2026-09-07: `Onboarding.tsx` and
 * `ActivityLogCard.tsx` each drew a failure message with no announcement role, so a press that did
 * nothing was indistinguishable from one that worked. Both were one-line fixes. Nothing stopped a
 * third, so the one-off scan that found them is kept here and runs on every suite.
 *
 * It reads the shipped component sources rather than a fixture - a test over a fixture would only
 * prove the fixture is fine.
 *
 * WHAT IT RECOGNISES, deliberately narrowly: an element whose class marks it as danger styling and
 * whose ENTIRE content is a single bound expression - `<p className="... text-danger">{error}</p>`.
 * That shape is a rendered message, never a static label, so `<span className="text-danger">Delete
 * </span>` and danger-styled icons do not trip it. A guard that cries wolf gets deleted by the next
 * person, so it stays this specific; the cost is that a surface written in another shape is not
 * covered by it.
 */
describe('every rendered error surface announces itself', () => {
  /*
   * `import.meta.glob(... '?raw')` is the same mechanism `focusAffordance.test.ts` uses to read
   * shipped component sources - it is a Vite transform, so it needs no node types and works
   * wherever the suite runs.
   */
  const SOURCES = import.meta.glob('../**/*.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>

  const DANGER_BINDING =
    /<(p|span|div)\b([^>]*\btext-danger\b[^>]*)>\s*\{\s*([A-Za-z_$][\w$.?[\]]*)\s*\}\s*<\/\1>/g

  const surfaces = Object.entries(SOURCES)
    .filter(([path]) => !path.includes('.test.'))
    .flatMap(([path, source]) =>
      [...source.matchAll(DANGER_BINDING)].map((match) => ({
        where: `${path}:${source.slice(0, match.index).split('\n').length}`,
        binding: match[3],
        announced: /role="(alert|status)"/.test(match[2]),
      })),
    )

  it('finds the error surfaces it is supposed to be checking', () => {
    /*
     * Without this the guard is worthless: a refactor that splits these across several lines would
     * stop the pattern matching, the check below would pass over an empty list, and the suite would
     * advertise protection that is no longer there. Seven surfaces existed when this was written.
     */
    expect(surfaces.length, 'the danger-binding pattern matched nothing - the guard has gone blind')
      .toBeGreaterThanOrEqual(7)
  })

  it('gives every one of them role="alert" or role="status"', () => {
    const silent = surfaces.filter((surface) => !surface.announced)
    expect(
      silent.map((s) => `${s.where} renders {${s.binding}} with no announcement role`),
      'an error drawn but not announced reads as success to anyone not looking straight at it',
    ).toEqual([])
  })
})

describe('blocked workout requests', () => {
  it('shows the lifter-facing reason verbatim instead of the generic generation copy', () => {
    const err = new WorkoutRequestBlockedError('Chest (0%) is still recovering. No workout was created.')
    expect(formatErrorMessage(err, 'Could not generate workout')).toBe(err.message)
  })
})

// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import TestIntegrityReporter from './test-integrity-reporter.mjs'
import { assessTestRunIntegrity, createTestOutputScanner } from './test-run-output.mjs'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('test runner output integrity', () => {
  it.each(['forks', 'threads', 'vmForks', 'vmThreads'])(
    'recognizes %s worker-start failures without a pool-specific blind spot',
    (pool) => {
      const scanner = createTestOutputScanner()

      scanner.push(`[vitest-pool]: Failed to start ${pool} worker for test files example.test.ts.`)

      expect(scanner.hasFailure()).toBe(true)
    },
  )

  it('recognizes a marker split across output chunks and keeps the failure sticky', () => {
    const scanner = createTestOutputScanner(96)

    expect(scanner.push('Vitest caught 3 unhand')).toBe(false)
    expect(scanner.push('led errors during the test run.')).toBe(true)
    scanner.push('x'.repeat(500))

    expect(scanner.hasFailure()).toBe(true)
  })

  it('does not reject healthy test output', () => {
    const scanner = createTestOutputScanner()

    scanner.push('Test Files 123 passed (123)\nTests 1186 passed (1186)')

    expect(scanner.hasFailure()).toBe(false)
  })
})

describe('test run module accounting', () => {
  it('accepts exactly the scheduled modules with no unhandled errors', () => {
    expect(assessTestRunIntegrity(['a.test.ts', 'b.test.ts'], ['b.test.ts', 'a.test.ts'], 0)).toEqual({
      complete: true,
      expectedCount: 2,
      completedCount: 2,
      unhandledErrors: 0,
      missing: [],
      unexpected: [],
    })
  })

  it('reports omitted, unexpected, and duplicate-insensitive module evidence', () => {
    expect(
      assessTestRunIntegrity(
        ['a.test.ts', 'b.test.ts', 'b.test.ts'],
        ['b.test.ts', 'c.test.ts', 'c.test.ts'],
        2,
      ),
    ).toEqual({
      complete: false,
      expectedCount: 2,
      completedCount: 2,
      unhandledErrors: 2,
      missing: ['a.test.ts'],
      unexpected: ['c.test.ts'],
    })
  })
})

describe('test integrity reporter', () => {
  it('leaves a complete run successful and emits its file accounting', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const reporter = new TestIntegrityReporter()

    reporter.onTestRunStart([{ moduleId: 'a.test.ts' }, { moduleId: 'b.test.ts' }])
    reporter.onTestModuleEnd({ moduleId: 'b.test.ts' })
    reporter.onTestModuleEnd({ moduleId: 'a.test.ts' })
    reporter.onTestRunEnd([], [], 'passed')

    expect(stderr).toHaveBeenCalledWith(
      '[hypertrophyos-test-integrity] complete files=2/2 unhandled=0 reason=passed\n',
    )
  })

  it('sets a failing exit code when a scheduled module never reaches run-end', () => {
    const previousExitCode = process.exitCode
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
    const reporter = new TestIntegrityReporter()

    try {
      reporter.onTestRunStart([{ moduleId: 'a.test.ts' }, { moduleId: 'b.test.ts' }])
      reporter.onTestModuleEnd({ moduleId: 'a.test.ts' })
      reporter.onTestRunEnd([], [{}], 'passed')

      expect(process.exitCode).toBe(1)
      expect(stderr).toHaveBeenCalledWith(
        '[hypertrophyos-test-integrity] incomplete files=1/2 unhandled=1 reason=passed\n',
      )
      expect(stderr).toHaveBeenCalledWith(
        '[hypertrophyos-test-integrity] missing: b.test.ts\n',
      )
    } finally {
      process.exitCode = previousExitCode
    }
  })
})

const FAILURE_PATTERNS = [
  /Failed to start \S+ worker/,
  /Timeout starting \S+ runner/,
  /Timeout waiting for worker to respond/,
  /Vitest caught \d+ unhandled errors?/,
  /\[hypertrophyos-test-integrity\] incomplete/,
]

export const DEFAULT_OUTPUT_TAIL_BYTES = 4096

function chunkText(chunk) {
  return typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
}

/**
 * Keep a bounded, sticky scan of Vitest output. A worker-start marker can be split across stream
 * chunks, and later output can push it out of the tail, so the failure bit must remain set once seen.
 */
export function createTestOutputScanner(tailBytes = DEFAULT_OUTPUT_TAIL_BYTES) {
  let tail = ''
  let failed = false

  return {
    push(chunk) {
      tail = (tail + chunkText(chunk)).slice(-tailBytes)
      if (!failed && FAILURE_PATTERNS.some((pattern) => pattern.test(tail))) failed = true
      return failed
    },
    hasFailure() {
      return failed
    },
  }
}

/**
 * Compare the modules Vitest scheduled with the modules that reached its run-end reporter. This is
 * stronger than trusting process exit alone: Vitest 4.1.9 can report exit 0 after worker startup
 * failures, even though the omitted modules never ran.
 */
export function assessTestRunIntegrity(expectedModuleIds, completedModuleIds, unhandledErrorCount) {
  const expected = new Set(expectedModuleIds)
  const completed = new Set(completedModuleIds)
  const missing = [...expected].filter((moduleId) => !completed.has(moduleId)).sort()
  const unexpected = [...completed].filter((moduleId) => !expected.has(moduleId)).sort()
  const unhandledErrors = Math.max(0, Number(unhandledErrorCount) || 0)

  return {
    complete: missing.length === 0 && unexpected.length === 0 && unhandledErrors === 0,
    expectedCount: expected.size,
    completedCount: completed.size,
    unhandledErrors,
    missing,
    unexpected,
  }
}

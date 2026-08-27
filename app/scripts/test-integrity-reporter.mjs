import { assessTestRunIntegrity } from './test-run-output.mjs'

function sample(moduleIds) {
  if (moduleIds.length === 0) return ''
  const shown = moduleIds.slice(0, 5).join(', ')
  return moduleIds.length > 5 ? `${shown}, ...` : shown
}

/**
 * Machine-checkable companion to Vitest's human reporter. The scheduled specification list is the
 * contract; every one of those modules must reach run-end and no unhandled runner errors may exist.
 */
export default class TestIntegrityReporter {
  expectedModuleIds = []
  completedModuleIds = new Set()

  onTestRunStart(specifications) {
    this.expectedModuleIds = specifications.map((specification) => specification.moduleId)
    this.completedModuleIds.clear()
  }

  onTestModuleEnd(testModule) {
    this.completedModuleIds.add(testModule.moduleId)
  }

  onTestRunEnd(_testModules, unhandledErrors, reason) {
    const result = assessTestRunIntegrity(
      this.expectedModuleIds,
      this.completedModuleIds,
      unhandledErrors.length,
    )
    const status = result.complete ? 'complete' : 'incomplete'
    const summary = [
      `[hypertrophyos-test-integrity] ${status}`,
      `files=${result.completedCount}/${result.expectedCount}`,
      `unhandled=${result.unhandledErrors}`,
      `reason=${reason}`,
    ].join(' ')

    if (result.complete) {
      // Keep machine-readable reporters such as JSON/TAP valid on stdout.
      process.stderr.write(`${summary}\n`)
      return
    }

    process.stderr.write(`${summary}\n`)
    if (result.missing.length > 0) {
      process.stderr.write(`[hypertrophyos-test-integrity] missing: ${sample(result.missing)}\n`)
    }
    if (result.unexpected.length > 0) {
      process.stderr.write(`[hypertrophyos-test-integrity] unexpected: ${sample(result.unexpected)}\n`)
    }
    process.exitCode = 1
  }
}

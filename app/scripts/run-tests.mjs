/*
 * Test launcher: runs vitest with Node's built-in Web Storage disabled.
 *
 * Node 25 ships Web Storage as a built-in global. Started without a valid `--localstorage-file`
 * it still defines `globalThis.localStorage`, but as a bare object with no `setItem` — and that
 * global SHADOWS the real `Storage` jsdom would otherwise install. Any test touching storage then
 * dies with "localStorage.setItem is not a function", a message that blames the test rather than
 * the runtime. It reddened the full-suite gate for every dispatcher task until it was traced.
 *
 * Reproduce with no test runner involved:
 *
 *     $ node -e "console.log(typeof localStorage, typeof localStorage.setItem)"
 *     object undefined
 *
 * Disabling Node's implementation hands storage back to jsdom, which provides the real thing.
 *
 * WHY A LAUNCHER RATHER THAN A FLAG ON THE SCRIPT. Two simpler routes were tried and measured:
 *   - `poolOptions.forks.execArgv` does not reach the workers; vitest sets their execArgv itself.
 *   - `node --no-experimental-webstorage ./node_modules/vitest/vitest.mjs` fails for the same
 *     reason — the flag stays in the parent and the forked worker never sees it.
 * `NODE_OPTIONS` is an environment variable, so it is inherited by every child vitest spawns,
 * which is the only one of the three that actually works. Setting it inline in the npm script
 * (`NODE_OPTIONS=... vitest`) is not portable to Windows `cmd`, and this repo runs on Windows.
 *
 * `src/testSetup.ts` still repairs storage defensively for anyone invoking `npx vitest` directly,
 * bypassing this launcher. With this flag in place that repair is inert, because the ambient
 * storage is already usable.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTestOutputScanner } from './test-run-output.mjs'

const FLAG = '--no-experimental-webstorage'
const require = createRequire(import.meta.url)

const nodeOptions = [process.env.NODE_OPTIONS, FLAG].filter(Boolean).join(' ')

/*
 * vitest's `exports` map does not expose `./vitest.mjs`, so `require.resolve('vitest/vitest.mjs')`
 * throws ERR_PACKAGE_PATH_NOT_EXPORTED even though the file is right there. Resolve the package
 * directory instead and join the entry point onto it, falling back to the local node_modules for
 * layouts where `./package.json` is not exported either.
 */
function resolveVitest() {
  try {
    return join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs')
  } catch {
    const local = join(dirname(dirname(fileURLToPath(import.meta.url))), 'node_modules/vitest/vitest.mjs')
    if (existsSync(local)) return local
    throw new Error('Could not locate the vitest entry point')
  }
}

const vitestBin = resolveVitest()
const integrityReporter = fileURLToPath(new URL('./test-integrity-reporter.mjs', import.meta.url))

/*
 * A SUITE THAT DID NOT RUN MUST NOT REPORT SUCCESS.
 *
 * Observed on this machine: under load, vitest could not start forks workers for 64 of the 123
 * test files - `[vitest-pool]: Failed to start forks worker ... Timeout waiting for worker to
 * respond` - reported `59 passed`, printed "Vitest caught 64 unhandled errors ... This might cause
 * false positive tests", and then **exited 0**.
 *
 * That exit code is what the dispatcher gates every task on, so a run where half the suite never
 * executed would be accepted as green. Silence about untested code is worse than a red run: a red
 * run gets looked at.
 *
 * The injected integrity reporter compares every scheduled module with the modules that actually
 * reach run-end. Output is also streamed through a pool-independent scanner as a fallback. Its
 * rolling tail crosses chunk boundaries, and its failure bit stays sticky after a marker scrolls
 * out of that bounded window.
 */
const outputScanner = createTestOutputScanner()

function scan(chunk, sink) {
  sink.write(chunk)
  outputScanner.push(chunk)
}

const vitestArgs = process.argv.slice(2)
const hasUserReporter = vitestArgs.some((arg) => arg === '--reporter' || arg.startsWith('--reporter='))
const reporterArgs = hasUserReporter ? [] : ['--reporter=default']
reporterArgs.push(`--reporter=${integrityReporter}`)

const child = spawn(process.execPath, [vitestBin, ...vitestArgs, ...reporterArgs], {
  stdio: ['inherit', 'pipe', 'pipe'],
  env: { ...process.env, NODE_OPTIONS: nodeOptions },
})

child.stdout.on('data', (chunk) => scan(chunk, process.stdout))
child.stderr.on('data', (chunk) => scan(chunk, process.stderr))

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  if (code === 0 && outputScanner.hasFailure()) {
    for (const line of [
      '',
      '[run-tests] Vitest exited 0, but some test files never ran (worker startup failed, or',
      '[run-tests] unhandled errors were reported). Treating this as a FAILURE: a suite that did',
      '[run-tests] not execute must not gate a change as green. Re-run when the machine is quieter.',
      '',
    ]) {
      process.stderr.write(line + String.fromCharCode(10))
    }
    process.exit(1)
    return
  }
  // Otherwise preserve the runner's own result: the dispatcher gates on this exit code.
  process.exit(code ?? 1)
})

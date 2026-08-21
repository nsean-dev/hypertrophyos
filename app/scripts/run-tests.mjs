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

const child = spawn(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, NODE_OPTIONS: nodeOptions },
})

child.on('exit', (code, signal) => {
  // Preserve the runner's own result: the dispatcher gates on this exit code.
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 1)
})

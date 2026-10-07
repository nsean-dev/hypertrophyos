import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const testRunner = fileURLToPath(new URL('./run-tests.mjs', import.meta.url))
const testFiles = ['src/engines/targets.test.ts', 'src/features/targets/Targets.test.tsx', 'src/ui/analyticsIntegrity.test.tsx']
const child = spawn(process.execPath, [testRunner, 'run', ...testFiles], {
  stdio: 'inherit',
  env: { ...process.env, TZ: 'America/New_York' },
})

child.on('error', (error) => {
  process.stderr.write(`Could not start DST target tests: ${error.message}\n`)
  process.exitCode = 1
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.stderr.write(`DST target tests exited on signal ${signal}\n`)
    process.exitCode = 1
    return
  }
  process.exitCode = code ?? 1
})

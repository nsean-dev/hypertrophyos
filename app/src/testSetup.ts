/*
 * Test environment repair: a working `localStorage`.
 *
 * Node 25 ships Web Storage as a built-in global. When the runtime is started without a valid
 * `--localstorage-file` it still defines `globalThis.localStorage`, but as a bare object with no
 * `setItem`/`getItem`. That global shadows the one jsdom would otherwise provide, so any test
 * touching storage dies with "localStorage.setItem is not a function" — a message that points at
 * the test rather than at the toolchain, which cost a full debugging session once already.
 *
 * Reproducible with no test runner involved:
 *
 *     $ node -e "console.log(typeof localStorage, typeof localStorage.setItem)"
 *     object undefined
 *     Warning: `--localstorage-file` was provided without a valid path
 *
 * Setting jsdom's `url` does not help, because the broken global never came from jsdom.
 *
 * This installs an in-memory Storage only when the ambient one is unusable, so a correctly
 * configured runtime (or a real browser) keeps its own implementation untouched.
 */

function createMemoryStorage(): Storage {
  const entries = new Map<string, string>()
  return {
    get length() {
      return entries.size
    },
    clear: () => entries.clear(),
    getItem: (key: string) => entries.get(key) ?? null,
    key: (index: number) => [...entries.keys()][index] ?? null,
    removeItem: (key: string) => void entries.delete(key),
    setItem: (key: string, value: string) => void entries.set(key, String(value)),
  }
}

function isUsable(candidate: unknown): boolean {
  return typeof (candidate as Storage | undefined)?.setItem === 'function'
}

if (!isUsable(globalThis.localStorage)) {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: createMemoryStorage(),
  })
}

if (!isUsable(globalThis.sessionStorage)) {
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    writable: true,
    value: createMemoryStorage(),
  })
}

// Match the slower CI runners: Testing Library's default 1 s waitFor budget is shorter than a
// full-screen re-render under parallel load. Real hangs still fail at Vitest's testTimeout.
import { configure } from '@testing-library/react'
configure({ asyncUtilTimeout: 5_000 })

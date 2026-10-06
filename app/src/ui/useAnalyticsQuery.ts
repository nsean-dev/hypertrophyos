import { useSyncExternalStore } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { exerciseContentRevision, subscribeExerciseContent } from '../db/content'

const REFRESH_MS = 60_000
let clockRevision = 0
const clockListeners = new Set<() => void>()
let stopClock: (() => void) | undefined
const clockSnapshot = () => clockRevision

function refreshClock() {
  if (document.visibilityState === 'hidden') return
  clockRevision += 1
  clockListeners.forEach(listener => listener())
}

function subscribeClock(listener: () => void): () => void {
  clockListeners.add(listener)
  if (clockListeners.size === 1) {
    const interval = window.setInterval(refreshClock, REFRESH_MS)
    window.addEventListener('focus', refreshClock)
    window.addEventListener('pageshow', refreshClock)
    document.addEventListener('visibilitychange', refreshClock)
    stopClock = () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', refreshClock)
      window.removeEventListener('pageshow', refreshClock)
      document.removeEventListener('visibilitychange', refreshClock)
    }
  }
  return () => {
    clockListeners.delete(listener)
    if (clockListeners.size === 0) {
      stopClock?.()
      stopClock = undefined
    }
  }
}

/** Source-derived analytics also depend on passing time and the hydrated exercise catalog. */
export function useAnalyticsQuery<T>(query: () => T | Promise<T>, dependencies: unknown[]): T | undefined {
  const clock = useSyncExternalStore(subscribeClock, clockSnapshot, clockSnapshot)
  const content = useSyncExternalStore(subscribeExerciseContent, exerciseContentRevision, exerciseContentRevision)
  return useLiveQuery<T>(query, [...dependencies, clock, content])
}

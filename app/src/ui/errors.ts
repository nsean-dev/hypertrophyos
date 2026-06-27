// Tiny app-wide error surface. Offline write paths (logging a set, saving a
// setting, importing) can fail when IndexedDB rejects — quota exceeded, a blocked
// upgrade, private-mode eviction. For a logging app, a silently-dropped write is
// the worst failure mode, so every mutation routes failures here and a toast tells
// the user it didn't save. main.tsx also forwards unhandledrejection as a net.

type Listener = (message: string) => void
const listeners = new Set<Listener>()

/** Surface an error to the user (toast) and the console. Safe to call anywhere. */
export function reportError(err: unknown, context?: string): void {
  const base = err instanceof Error ? err.message : String(err)
  const message = context ? `${context}: ${base}` : base
  // eslint-disable-next-line no-console
  console.error('[HypertrophyOS]', context ?? '', err)
  for (const l of listeners) l(message)
}

/** Subscribe to surfaced errors; returns an unsubscribe fn. */
export function subscribeError(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Wrap a fire-and-forget promise so a rejection surfaces instead of vanishing. */
export function surface<T>(p: Promise<T>, context?: string): Promise<T | void> {
  return p.catch((err) => reportError(err, context))
}

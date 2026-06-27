import { useEffect, useState } from 'react'
import { subscribeError } from './errors'

/** Dismissible banner that shows the latest surfaced error. Auto-hides after 6s. */
export default function ErrorToast() {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = subscribeError((msg) => {
      setMessage(msg)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => setMessage(null), 6000)
    })
    return () => {
      unsubscribe()
      if (timer) clearTimeout(timer)
    }
  }, [])

  if (!message) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex justify-center px-4">
      <div
        role="alert"
        className="pointer-events-auto flex max-w-md items-start gap-3 rounded-card border border-rose-500/40 bg-surface px-4 py-3 text-sm text-rose-200 shadow-lg backdrop-blur"
      >
        <span className="mt-0.5 shrink-0">⚠️</span>
        <span className="min-w-0 flex-1 break-words">{message}</span>
        <button
          onClick={() => setMessage(null)}
          aria-label="Dismiss"
          className="shrink-0 text-muted hover:text-ink"
        >
          ✕
        </button>
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { subscribeError, type ErrorAction } from './errors'
import { Button } from './Button'

type ToastState = {
  message: string
  action?: ErrorAction
}

/** Dismissible banner for safe, actionable errors. Retryable failures stay visible until acted on. */
export default function ErrorToast() {
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = subscribeError((message, action) => {
      setToast({ message, action })
      if (timer) clearTimeout(timer)
      timer = action ? undefined : setTimeout(() => setToast(null), 6000)
    })
    return () => {
      unsubscribe()
      if (timer) clearTimeout(timer)
    }
  }, [])

  if (!toast) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-50 flex justify-center pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
      <div
        role="alert"
        className="pointer-events-auto flex max-w-md items-start gap-3 rounded-card border border-danger/40 bg-surface px-4 py-3 text-sm text-danger shadow-lg backdrop-blur-sm"
      >
        <span className="mt-0.5 shrink-0">!</span>
        <span className="min-w-0 flex-1 wrap-break-word">{toast.message}</span>
        {toast.action && (
          <Button
            variant="ghost"
            size="xs"
            radius="md"
            className="shrink-0"
            onClick={() => {
              const action = toast.action
              if (!action) return
              setToast(null)
              action.onClick()
            }}
          >
            {toast.action.label}
          </Button>
        )}
        <Button
          variant="ghost"
          size="xs"
          radius="full"
          className="shrink-0 w-11"
          onClick={() => setToast(null)}
          aria-label="Dismiss"
        >
          x
        </Button>
      </div>
    </div>
  )
}

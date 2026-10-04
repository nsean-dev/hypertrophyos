import { describe, expect, it, vi } from 'vitest'
import { installViewTransitionGuard } from './viewTransitions'

// The app tsconfig has no Node types; Vitest runs this file in Node, where `process` exists.
type RejectionListener = (reason: unknown) => void
const nodeProcess = (globalThis as unknown as {
  process: { on(event: 'unhandledRejection', listener: RejectionListener): void; off(event: 'unhandledRejection', listener: RejectionListener): void }
}).process

function fakeDocument(transition: Partial<ViewTransition>) {
  const startViewTransition = vi.fn(() => transition as ViewTransition)
  return { doc: { startViewTransition } as unknown as Document, startViewTransition }
}

describe('installViewTransitionGuard', () => {
  it('handles aborted ready/finished promises so a skipped animation is not an app error', async () => {
    const aborted = new DOMException('Transition was aborted because of invalid state', 'InvalidStateError')
    const unhandled = vi.fn()
    nodeProcess.on('unhandledRejection', unhandled)
    try {
      const { doc, startViewTransition } = fakeDocument({
        ready: Promise.reject(aborted),
        finished: Promise.reject(aborted),
        updateCallbackDone: Promise.resolve(),
      })
      installViewTransitionGuard(doc)
      const update = () => undefined
      doc.startViewTransition(update)

      expect(startViewTransition).toHaveBeenCalledWith(update)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(unhandled).not.toHaveBeenCalled()
    } finally {
      nodeProcess.off('unhandledRejection', unhandled)
    }
  })

  it('leaves updateCallbackDone unhandled, so a failed page update still reaches the user', async () => {
    const updateFailed = new Error('route render failed')
    const updateCallbackDone = Promise.reject(updateFailed)
    const { doc } = fakeDocument({
      ready: Promise.resolve(),
      finished: Promise.resolve(),
      updateCallbackDone,
    })
    installViewTransitionGuard(doc)

    const transition = doc.startViewTransition(() => undefined)
    expect(transition.updateCallbackDone).toBe(updateCallbackDone)
    await expect(transition.updateCallbackDone).rejects.toBe(updateFailed)
  })

  it('does nothing on browsers without view transitions', () => {
    const doc = {} as Document
    expect(() => installViewTransitionGuard(doc)).not.toThrow()
    expect(doc.startViewTransition).toBeUndefined()
  })
})

/**
 * Keep aborted view transitions from surfacing as app errors.
 *
 * Screen changes animate through the View Transitions API (React Router's `viewTransition`). A
 * transition is routinely aborted: a second tab tap lands mid-fade, or iOS backgrounds the app
 * mid-transition. The browser then rejects the transition's `ready` and `finished` promises with an
 * InvalidStateError/AbortError. Nothing awaits them, so each abort became an unhandled rejection,
 * and the global handler in main.tsx showed "The app hit an unexpected problem" for what was only a
 * skipped animation (measured: one fast tab switch while the page was hidden raised it).
 *
 * An abort skips the animation only; the navigation's DOM update still runs. So `ready` and
 * `finished` are handled here, while `updateCallbackDone` is deliberately left alone: its rejection
 * means the page update itself failed, which is a real error that must still reach the user.
 */
export function installViewTransitionGuard(doc: Document = document): void {
  if (typeof doc.startViewTransition !== 'function') return
  const start = doc.startViewTransition.bind(doc)
  const guarded = ((...args: Parameters<Document['startViewTransition']>) => {
    const transition = start(...args)
    transition.ready.catch(() => undefined)
    transition.finished.catch(() => undefined)
    return transition
  }) as Document['startViewTransition']
  doc.startViewTransition = guarded
}

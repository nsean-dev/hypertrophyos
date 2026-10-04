/**
 * A generation request that cannot succeed as asked (for example, every picked muscle is still
 * recovering). The message is written for the lifter and shown verbatim, so it must name the
 * reason and the way forward; retrying the same request would only fail again.
 */
export class WorkoutRequestBlockedError extends Error {
  override name = 'WorkoutRequestBlockedError'
}

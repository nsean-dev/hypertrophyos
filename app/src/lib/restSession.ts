import { cancelNativeRestAlert, cancelNativeRestAlertForWorkout } from './nativeRestAlert'
import { endRestActivity } from './nativeRestActivity'
import { clearRestTimer, clearRestTimerForWorkout } from './restTimerPersistence'

/** Data replacement or erasure invalidates the rest session, regardless of its workout id. */
export function endRestSession(): Promise<void> {
  clearRestTimer()
  void endRestActivity()
  // The OS may still have an alert even if persistence failed or its record was already removed.
  return cancelNativeRestAlert()
}

/**
 * End a rest period because its workout was finished or discarded: drop the persisted record (only
 * if it is this workout's) and the pending native alert, so neither outlives the session.
 */
export function endRestForWorkout(workoutId: string): void {
  const clearedRecord = clearRestTimerForWorkout(workoutId)
  void cancelNativeRestAlertForWorkout(workoutId, clearedRecord)
  void endRestActivity(workoutId)
}

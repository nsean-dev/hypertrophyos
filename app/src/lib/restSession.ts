import { cancelNativeRestAlert } from './nativeRestAlert'
import { clearRestTimerForWorkout } from './restTimerPersistence'

/**
 * End a rest period because its workout was finished or discarded: drop the persisted record (only
 * if it is this workout's) and the pending native alert, so neither outlives the session.
 */
export function endRestForWorkout(workoutId: string): void {
  if (clearRestTimerForWorkout(workoutId)) void cancelNativeRestAlert()
}

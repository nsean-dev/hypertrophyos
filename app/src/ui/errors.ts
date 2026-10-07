// Tiny app-wide error surface. Offline write paths (logging a set, saving a
// setting, importing) can fail when IndexedDB rejects — quota exceeded, a blocked
// upgrade, private-mode eviction. For a logging app, a silently-dropped write is
// the worst failure mode, so every mutation routes failures here and a toast tells
// the user what happened without leaking storage or browser internals. main.tsx
// also forwards unhandledrejection as a net.
import { GroupedSetValidationError } from '../lib/groupedSet'
import { isNativeApp } from '../lib/platform'
import { WorkoutRequestBlockedError } from '../lib/workoutRequestError'

export interface ErrorAction {
  label: string
  onClick: () => void
}

type Listener = (message: string, action?: ErrorAction) => void
const listeners = new Set<Listener>()

function diagnosticText(err: unknown): string {
  if (err instanceof Error) return `${err.name} ${err.message}`
  if (typeof err === 'string') return err
  return ''
}

function isStorageFailure(err: unknown): boolean {
  return /quota|storage|indexed\s*db|database|transaction|constraint|abort|blocked|read.?only|disk|out of space|versionerror|invalidstate|unknownerror|dataerror|notallowed/i.test(
    diagnosticText(err),
  )
}

function isFileReadFailure(err: unknown): boolean {
  return /notreadable|could not read|unable to read|read.+file|file.+read/i.test(diagnosticText(err))
}

function nextStep(action?: ErrorAction): string {
  return action ? ` Tap ${action.label}.` : ' Try again.'
}

function withNextStep(message: string, action?: ErrorAction): string {
  return `${message}${nextStep(action)}`
}

function importFailureMessage(
  context: string,
  err: unknown,
  action?: ErrorAction,
): string {
  if (isFileReadFailure(err)) {
    if (context === 'Restore failed') {
      return withNextStep(
        'The backup file could not be read. Your existing data is still on this device; nothing was replaced.',
        action,
      )
    }
    return withNextStep(
      'The file could not be read. No saved data was changed. Choose the file again.',
      action,
    )
  }

  if (isStorageFailure(err)) {
    if (context === 'Restore failed') {
      return withNextStep(
        'The backup could not be restored because device storage rejected the write. Your existing data is still on this device; nothing was replaced. Free space and check device storage.',
        action,
      )
    }
    return withNextStep(
      'The file could not be imported because device storage rejected the write. No new records were added. Free space and check device storage.',
      action,
    )
  }

  if (context === 'Restore failed') {
    return withNextStep(
      'This file is not a valid HypertrophyOS backup. Nothing was replaced. Choose a JSON backup exported by HypertrophyOS.',
      action,
    )
  }

  if (context === 'Could not import template') {
    return withNextStep(
      'This file is not a valid HypertrophyOS saved-workout file. Nothing was imported. Choose a saved-workout JSON export.',
      action,
    )
  }

  if (context === 'Could not import program') {
    return withNextStep(
      'This file is not a valid HypertrophyOS program file. Nothing was imported. Choose a program JSON export.',
      action,
    )
  }

  return withNextStep(
    'This CSV is not a valid HypertrophyOS workout export. No workouts were added. Choose a HypertrophyOS CSV export.',
    action,
  )
}

/*
 * Exported so the leak test can enumerate every context rather than a sample of them: a context
 * added here is then automatically checked for leaking exception text and for carrying a next step,
 * instead of relying on whoever adds it to also remember a test.
 */
export const STATIC_FAILURE_COPY: Record<string, string> = {
  'Could not start workout': 'The new workout was not created. Your existing workouts are safe.',
  'Could not generate workout': 'The generated workout was not created. Your existing workouts and plan are safe.',
  'Could not resume workout': 'The workout was not resumed. Its saved sets and current state are unchanged.',
  'Could not switch gym profile': 'The gym profile was not changed. Your plan and workouts are unchanged.',
  'Could not apply gym profile': 'The gym profile was not applied. Your plan and workouts are unchanged.',
  'Could not start from template': 'The workout was not created from the saved workout. The template and existing workouts are safe.',
  'Could not start program workout': 'The program workout was not created. The program and existing workouts are unchanged.',
  'Could not skip program rest day': 'The program rest day was not skipped. Program progress is unchanged.',
  'Could not start on-demand workout': 'The on-demand workout was not created. Your existing workouts are safe.',
  'Could not rename template': 'The saved workout name was not changed. The existing template is unchanged.',
  'Could not delete template': 'The saved workout was not deleted. Your existing template data is unchanged.',
  'Could not duplicate template': 'The saved workout was not duplicated. The original template is unchanged.',
  'Could not export template': 'The saved workout was not exported. Your templates are safe; check browser downloads.',
  'Could not move exercise': 'The saved workout exercise was not moved. The saved workout is unchanged.',
  'Could not replace saved exercise': 'The saved workout exercise was not replaced. The saved workout is unchanged.',
  'Could not save exercise prescription': 'The exercise prescription was not saved. The existing saved workout is unchanged. Check the fields.',
  'Could not log activity': 'That activity was not saved. Your existing workout data is safe.',
  'Could not pause workout': 'The workout was not paused. Its saved sets remain on this device.',
  'Could not finish workout': 'The workout was not marked complete. Its saved sets remain on this device.',
  'Could not discard workout': 'The workout was not discarded. Its saved sets remain on this device.',
  'Could not save template': 'The saved workout template was not created. Your workout and existing templates are safe.',
  'Could not group exercises': 'The superset was not saved. Exercise order and logged sets are unchanged.',
  'Could not ungroup exercises': 'The superset was not removed. Exercise order and logged sets are unchanged.',
  'Could not rename workout': 'The workout name was not changed. The workout and its logged sets are unchanged.',
  'Could not remove exercise': 'The exercise was not removed. Its logged data and the rest of the workout are unchanged.',
  'Could not save activity': 'That activity edit was not saved. The previously saved activity is unchanged.',
  'Could not delete activity': 'The activity was not deleted. Your logged workout data is unchanged.',
  'Could not log set': 'That set was not saved. Your existing workout data is safe.',
  'Could not log warm-up': 'That warm-up was not saved. Your existing workout data is safe.',
  'Could not replace exercise': 'The exercise was not replaced. This workout is unchanged.',
  'Could not save set': 'That set edit was not saved. The previously saved set is unchanged.',
  'Could not delete set': 'The set was not deleted. Your logged workout data is unchanged.',
  'Could not save bout': 'That bout was not saved. Your existing group is unchanged; check the fields.',
  'Could not delete bout': 'That bout was not deleted. Your existing group is unchanged.',
  'Could not save body metric': 'That body snapshot was not saved. Your existing body data is safe.',
  'Could not delete body metric': 'The body snapshot was not deleted. Your existing body data is unchanged.',
  'Could not save progress photo': 'That progress photo was not saved. Existing photos and workout data are safe.',
  'Could not delete progress photo': 'The progress photo was not deleted. Your existing photos are unchanged.',
  'Could not add past workout': 'The past workout was not added. Your existing history is safe.',
  'Could not build workout report': 'The workout report could not be built. Your workout and logged sets are safe.',
  'Could not prepare workout report': 'The workout report could not be prepared. Your workout and logged sets are safe.',
  'Could not share workout report': 'The workout report was not shared. Your workout and logged sets are safe; try another share method.',
  'Could not export PNG workout card': 'The PNG workout card was not exported. Your workout and logged sets are safe; check browser downloads.',
  'Could not export workout card': 'The workout card was not exported. Your workout and logged sets are safe; check browser downloads.',
  'Could not export backup': 'The backup was not exported. Your local data is still on this device; check browser downloads.',
  'Could not export workout CSV': 'The workout CSV was not exported. Your local data is still on this device; check browser downloads.',
  'Could not read file': 'The CSV file could not be read. No workouts were changed.',
  'Could not save custom exercise': 'The custom exercise was not saved. Existing exercises are unchanged.',
  'Could not delete custom exercise': 'The custom exercise was not deleted. Your existing exercise data is unchanged.',
  'Could not save exercise photos offline': 'The exercise photos were not saved for offline use. Workouts and backups are safe.',
  'Could not save exercise feedback': 'That exercise feedback was not saved. Existing feedback is unchanged.',
  'Could not save filtered exercise photos offline': 'The filtered exercise photos were not saved for offline use. Workouts and backups are safe.',
  'Could not create program': 'The program was not created. Your existing programs and workouts are unchanged.',
  'Could not generate program': 'The generated program was not created. Your existing programs and workouts are unchanged.',
  'Could not create starter program': 'The starter program was not created. Your existing programs and workouts are unchanged.',
  'Could not replace program exercise': 'The program exercise was not replaced. The program and workout history are unchanged.',
  'Could not add program exercise': 'The exercise was not added to the program. The program and workout history are unchanged.',
  'Could not move program exercise': 'The program exercise was not moved. The program is unchanged.',
  'Could not remove program exercise': 'The program exercise was not removed. The program and workout history are unchanged.',
  'Could not move program day': 'The program day was not moved. The program is unchanged.',
  'Could not duplicate program day': 'The program day was not duplicated. The original program is unchanged.',
  'Could not rename program day': 'The program day name was not changed. The program is unchanged.',
  'Could not add program day': 'The program day was not added. The program is unchanged.',
  'Could not add blank program day': 'The blank program day was not added. The program is unchanged.',
  'Could not add rest day': 'The rest day was not added. The program is unchanged.',
  'Could not mark program day as training': 'The program day was not changed to training. The program is unchanged.',
  'Could not mark program day as rest': 'The program day was not changed to rest. The program is unchanged.',
  'Could not delete program day': 'The program day was not deleted. The program is unchanged.',
  'Could not save gym profile': 'The gym profile was not saved. Existing gym profiles are unchanged.',
  'Could not delete gym profile': 'The gym profile was not deleted. Your plan and existing profiles are unchanged.',
  'Could not activate program': 'The program was not activated. Existing programs and workout history are unchanged.',
  'Could not restart program': 'The program was not restarted. Its history and current plan are unchanged.',
  'Could not export program': 'The program was not exported. Your programs and workout history are safe; check browser downloads.',
  'Could not update scheduled deload': 'The scheduled deload was not changed. The program is unchanged.',
  'Could not update program settings': 'The program settings were not saved. The program and workout history are unchanged.',
  'Could not regenerate program': 'The program was not regenerated. Its existing plan and workout history are unchanged.',
  'Could not duplicate program': 'The program was not duplicated. The original program and history are unchanged.',
  'Could not rename program': 'The program name was not changed. The program is unchanged.',
  'Could not archive program': 'The program was not archived. Its history and plan are unchanged.',
  'Could not restore program': 'The program was not restored. Its archived state is unchanged.',
  'Could not delete program': 'The program was not deleted. Its workout history is safe.',
  'Could not save plan': 'That plan change was not saved. Your existing plan and workouts are unchanged.',
  'Could not save setting': 'That setting was not saved. Your existing settings are unchanged.',
  'Could not restart setup': 'Setup was not restarted. Your current plan and data are unchanged.',
  'Could not finish setup': 'Setup did not finish. Your existing data remains on this device; review the choices and start setup again.',
  'Could not load sample': 'The sample workout was not loaded. Your existing history is unchanged.',
  'Could not clear imported workouts': 'Imported workouts were not cleared. Your history is unchanged.',
  'Could not clear saved exercise photos': 'Saved exercise photos were not cleared. Workouts and backups are unchanged.',
}

const NATIVE_EXPORT_FAILURE_COPY: Record<string, string> = {
  'Could not export template': 'The saved workout was not exported. Your templates are safe; retry and choose a destination in the iOS share sheet.',
  'Could not export PNG workout card': 'The PNG workout card was not exported. Your workout and logged sets are safe; retry and choose a destination in the iOS share sheet.',
  'Could not export workout card': 'The workout card was not exported. Your workout and logged sets are safe; retry and choose a destination in the iOS share sheet.',
  'Could not export backup': 'The backup was not exported. Your local data is still on this device; retry and choose a destination in the iOS share sheet.',
  'Could not export workout CSV': 'The workout CSV was not exported. Your local data is still on this device; retry and choose a destination in the iOS share sheet.',
  'Could not export program': 'The program was not exported. Your programs and workout history are safe; retry and choose a destination in the iOS share sheet.',
}

/** Format a safe user message while keeping the original detail in the console only. */
export function formatErrorMessage(
  err: unknown,
  context?: string,
  action?: ErrorAction,
): string {
  if (err instanceof WorkoutRequestBlockedError) return err.message
  if (err instanceof GroupedSetValidationError) {
    return withNextStep(`${err.message} No saved data was changed.`, action)
  }
  if (context === 'Import failed' || context === 'Restore failed' || context?.startsWith('Could not import ')) {
    return importFailureMessage(context ?? 'Import failed', err, action)
  }

  if (context === 'Could not enable offline mode') {
    return withNextStep(
      'Offline mode could not be enabled. Your saved workouts remain on this device.',
      action,
    )
  }

  if (context === 'Unexpected error') {
    return withNextStep(
      'The app hit an unexpected problem. Your last confirmed data remains on this device; reload the app.',
      action,
    )
  }

  if (diagnosticText(err).toLowerCase().includes('choose left or right')) {
    return withNextStep(
      context === 'Could not log warm-up'
        ? 'Choose left or right before logging this warm-up. No warm-up was saved.'
        : 'Choose left or right before logging this set. No set was saved.',
      action,
    )
  }

  const staticCopy = context == null
    ? undefined
    : (isNativeApp() ? NATIVE_EXPORT_FAILURE_COPY[context] : undefined) ?? STATIC_FAILURE_COPY[context]
  if (staticCopy) return withNextStep(staticCopy, action)

  if (context?.startsWith('Exercise replaced for this workout')) {
    return withNextStep(
      'The exercise was replaced for this workout, but the program day was not updated. The logged workout is safe; retry the program update from My plan.',
      action,
    )
  }

  if (context?.startsWith('Could not ')) {
    const subject = context.slice('Could not '.length).replace(/[.]$/, '')
    return withNextStep(
      `Could not ${subject}. No confirmed change was made to your saved data.`,
      action,
    )
  }

  return withNextStep(
    'The app could not complete that action. Your last confirmed data remains on this device.',
    action,
  )
}

/** Surface an error to the user (toast) and the console. Safe to call anywhere. */
export function reportError(err: unknown, context?: string, action?: ErrorAction): void {
  const message = formatErrorMessage(err, context, action)
  // eslint-disable-next-line no-console
  console.error('[HypertrophyOS]', context ?? '', err)
  for (const l of listeners) l(message, action)
}

/** Subscribe to surfaced errors; returns an unsubscribe fn. */
export function subscribeError(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Wrap a fire-and-forget promise so a rejection surfaces instead of vanishing. */
export function surface<T>(
  p: Promise<T>,
  context?: string,
  retry?: ErrorAction | (() => Promise<T>),
): Promise<T | void> {
  return p.catch((err) => {
    const action: ErrorAction | undefined = typeof retry === 'function'
      ? { label: 'Retry', onClick: () => void surface(retry(), context, retry) }
      : retry
    reportError(err, context, action)
  })
}

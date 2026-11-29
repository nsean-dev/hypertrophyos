import {
  applyExternalExerciseMatches,
  previewExternalWorkoutCsv,
  type ExternalExerciseMatches,
  type StrongWeightUnit,
} from '../../lib/externalWorkoutCsv'
import { importGroupedWorkoutSessions, type ImportResult } from './csv'

/** Add supported third-party history using the same atomic writes and duplicate guard as local CSV. */
export async function importExternalWorkoutCsv(
  text: string,
  strongWeightUnit: StrongWeightUnit = 'kg',
  matches: ExternalExerciseMatches = new Map(),
): Promise<ImportResult> {
  const preview = applyExternalExerciseMatches(previewExternalWorkoutCsv(text, strongWeightUnit), matches)
  return importGroupedWorkoutSessions(preview.sessions, preview.rowsSkipped)
}

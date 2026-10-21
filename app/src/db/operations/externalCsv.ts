import { previewExternalWorkoutCsv, type StrongWeightUnit } from '../../lib/externalWorkoutCsv'
import { importGroupedWorkoutSessions, type ImportResult } from './csv'

/** Add supported third-party history using the same atomic writes and duplicate guard as local CSV. */
export async function importExternalWorkoutCsv(text: string, strongWeightUnit: StrongWeightUnit = 'kg'): Promise<ImportResult> {
  const preview = previewExternalWorkoutCsv(text, strongWeightUnit)
  return importGroupedWorkoutSessions(preview.sessions, preview.rowsSkipped)
}

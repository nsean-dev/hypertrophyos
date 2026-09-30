import {
db
} from '../db'
import { clamp,sanitizeNonNegative } from '../../lib/num'
import type {
ExerciseFeedback,
ExerciseFeedbackRecommendation
} from '../../types'
import { EXERCISE_FEEDBACK_RECOMMENDATION_VALUES,validLoggedAt } from './shared'

// ---- Exercise feedback ----------------------------------------------------

export type ExerciseFeedbackInput = Partial<
  Pick<ExerciseFeedback, 'rating' | 'recommendation' | 'restSeconds'>
>

export function exerciseFeedbackId(exerciseId: string): string {
  return `feedback:${exerciseId}`
}

export function sanitizeExerciseFeedbackRating(value: unknown): number | null {
  if (value == null) return null
  const n = typeof value === 'number' ? sanitizeNonNegative(value) : null
  return n == null || n < 1 ? null : clamp(Math.round(n), 1, 5)
}

export function sanitizeExerciseFeedbackRecommendation(
  value: unknown,
): ExerciseFeedbackRecommendation | null {
  return typeof value === 'string' &&
    EXERCISE_FEEDBACK_RECOMMENDATION_VALUES.includes(value as ExerciseFeedbackRecommendation)
    ? (value as ExerciseFeedbackRecommendation)
    : null
}

export function sanitizeExerciseFeedbackRestSeconds(value: unknown): number | null {
  if (value == null) return null
  const seconds = typeof value === 'number' ? sanitizeNonNegative(value) : null
  return seconds == null ? null : clamp(Math.round(seconds), 0, 3600)
}

export function normalizeExerciseFeedbackPatch(
  patch: ExerciseFeedbackInput,
): ExerciseFeedbackInput {
  return {
    rating: sanitizeExerciseFeedbackRating(patch.rating),
    recommendation: sanitizeExerciseFeedbackRecommendation(patch.recommendation),
    restSeconds: sanitizeExerciseFeedbackRestSeconds(patch.restSeconds),
  }
}

export interface ExerciseFeedbackBuildOptions {
  id?: string
  createdAt?: number
  now?: number
}

export function buildExerciseFeedbackRecord(
  exerciseId: string,
  data: ExerciseFeedbackInput,
  options: ExerciseFeedbackBuildOptions = {},
): ExerciseFeedback {
  const cleanExerciseId = exerciseId.trim()
  if (!cleanExerciseId) throw new Error('Exercise id is required.')
  const now = validLoggedAt(options.now ?? Date.now())
  return {
    id: options.id ?? exerciseFeedbackId(cleanExerciseId),
    exerciseId: cleanExerciseId,
    rating: sanitizeExerciseFeedbackRating(data.rating),
    recommendation: sanitizeExerciseFeedbackRecommendation(data.recommendation),
    restSeconds: sanitizeExerciseFeedbackRestSeconds(data.restSeconds),
    createdAt: validLoggedAt(options.createdAt ?? now),
    updatedAt: now,
  }
}

export async function getExerciseFeedback(
  exerciseId: string,
): Promise<ExerciseFeedback | undefined> {
  const cleanExerciseId = exerciseId.trim()
  if (!cleanExerciseId) return undefined
  return db.exerciseFeedback.get(exerciseFeedbackId(cleanExerciseId))
}

export async function listExerciseFeedback(): Promise<ExerciseFeedback[]> {
  return db.exerciseFeedback.orderBy('updatedAt').reverse().toArray()
}

export async function saveExerciseFeedback(
  exerciseId: string,
  patch: ExerciseFeedbackInput,
): Promise<ExerciseFeedback | null> {
  const cleanExerciseId = exerciseId.trim()
  if (!cleanExerciseId) throw new Error('Exercise id is required.')
  const id = exerciseFeedbackId(cleanExerciseId)
  return db.transaction('rw', db.exerciseFeedback, async () => {
    const current = await db.exerciseFeedback.get(id)
    const record = buildExerciseFeedbackRecord(
      cleanExerciseId,
      {
        rating: Object.prototype.hasOwnProperty.call(patch, 'rating')
          ? patch.rating
          : current?.rating,
        recommendation: Object.prototype.hasOwnProperty.call(patch, 'recommendation')
          ? patch.recommendation
          : current?.recommendation,
        restSeconds: Object.prototype.hasOwnProperty.call(patch, 'restSeconds')
          ? patch.restSeconds
          : current?.restSeconds,
      },
      { id, createdAt: current?.createdAt },
    )
    if (record.rating == null && record.recommendation == null && record.restSeconds == null) {
      await db.exerciseFeedback.delete(id)
      return null
    }
    await db.exerciseFeedback.put(record)
    return record
  })
}

export async function clearExerciseFeedback(exerciseId: string): Promise<void> {
  const cleanExerciseId = exerciseId.trim()
  if (cleanExerciseId) await db.exerciseFeedback.delete(exerciseFeedbackId(cleanExerciseId))
}

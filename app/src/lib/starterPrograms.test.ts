import { describe, expect, it } from 'vitest'
import {
  listStarterPrograms,
  resolveStarterProgram,
  STARTER_PROGRAMS,
} from './starterPrograms'
import { getExercise } from '../db/content'

describe('starter program catalog', () => {
  it('keeps the authored slugs stable and unique', () => {
    expect(STARTER_PROGRAMS.map((program) => program.slug)).toEqual([
      'starter-full-body',
      'bodyweight-base',
      'upper-lower-base',
      'push-pull-legs-base',
    ])
    expect(new Set(STARTER_PROGRAMS.map((program) => program.slug)).size).toBe(
      STARTER_PROGRAMS.length,
    )
  })

  it('resolves every exercise and keeps each fixed prescription usable', () => {
    const programs = listStarterPrograms()

    expect(programs).toHaveLength(STARTER_PROGRAMS.length)
    for (const program of programs) {
      expect(program.days.length).toBe(program.workoutsPerWeek)
      expect(program.scheduleDays.length).toBe(program.workoutsPerWeek)
      for (const day of program.days) {
        expect(day.name).toBeTruthy()
        expect(day.exercises.length).toBeGreaterThan(0)
        for (const exercise of day.exercises) {
          expect(exercise.exerciseId).toBeTruthy()
          expect(exercise.targetSets).toBeGreaterThan(0)
          expect(exercise.targetReps).toBeGreaterThan(0)
          expect(exercise.restSeconds).toBeGreaterThan(0)
        }
      }
    }
  })

  it('returns no program for an unknown slug', () => {
    expect(resolveStarterProgram('not-a-real-program')).toBeUndefined()
  })

  it('keeps the bodyweight starter free of equipment requirements', () => {
    const program = resolveStarterProgram('bodyweight-base')

    expect(program).toBeDefined()
    for (const day of program?.days ?? []) {
      for (const exercise of day.exercises) {
        expect(getExercise(exercise.exerciseId)?.equipment).toBe('body only')
      }
    }
  })
})

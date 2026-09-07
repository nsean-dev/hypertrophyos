import { describe, expect, it } from 'vitest'
import {
  listStarterPrograms,
  resolveStarterProgramDefinition,
  resolveStarterProgram,
  STARTER_PROGRAMS,
} from './starterPrograms'
import { findBundledExerciseByName, getExercise } from '../db/content'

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

  it('hides the whole starter when one bundled exercise is unavailable', () => {
    const definition = STARTER_PROGRAMS[0]
    const missingName = definition.days[1].exercises[1].exerciseName

    const resolved = resolveStarterProgramDefinition(
      definition,
      (name) => name === missingName ? undefined : findBundledExerciseByName(name),
    )

    expect(resolved).toBeNull()
  })

  it('hides malformed authored schedules, days, and prescriptions', () => {
    const source = structuredClone(STARTER_PROGRAMS[0])
    const withFirstPrescription = (
      patch: Partial<(typeof source.days)[number]['exercises'][number]>,
    ) => ({
      ...source,
      days: source.days.map((day, dayIndex) => ({
        ...day,
        exercises: day.exercises.map((exercise, exerciseIndex) =>
          dayIndex === 0 && exerciseIndex === 0 ? { ...exercise, ...patch } : exercise,
        ),
      })),
    })
    const invalidDefinitions = [
      { ...source, cycleCount: 0 },
      { ...source, sessionDurationMin: 9 },
      { ...source, scheduleDays: [1, 1, 5] },
      { ...source, workoutsPerWeek: 2 },
      { ...source, days: [{ ...source.days[0], name: '   ' }, ...source.days.slice(1)] },
      withFirstPrescription({ targetSets: 0 }),
      withFirstPrescription({ targetReps: 0 }),
      withFirstPrescription({ restSeconds: 0 }),
    ]

    for (const definition of invalidDefinitions) {
      expect(resolveStarterProgramDefinition(definition)).toBeNull()
    }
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

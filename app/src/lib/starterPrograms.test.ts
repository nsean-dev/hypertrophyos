import { describe, expect, it } from 'vitest'
import {
  listStarterPrograms,
  resolveStarterProgramDefinition,
  resolveStarterProgram,
  STARTER_PROGRAMS,
  type StarterProgramDefinition,
} from './starterPrograms'
import { findBundledExerciseByName, getExercise } from '../db/content'

const asStarterDefinition = (value: unknown) => value as StarterProgramDefinition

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

  it('preserves authored catalog ordering while resolving fresh nested copies', () => {
    const resolved = listStarterPrograms()

    expect(resolved.map((program) => program.slug)).toEqual(
      STARTER_PROGRAMS.map((program) => program.slug),
    )
    expect(resolved.map((program) => program.scheduleDays)).toEqual(
      STARTER_PROGRAMS.map((program) => program.scheduleDays),
    )
    expect(resolved.map((program) => program.days.map((day) => day.name))).toEqual(
      STARTER_PROGRAMS.map((program) => program.days.map((day) => day.name)),
    )
    expect(
      resolved.map((program) =>
        program.days.map((day) => day.exercises.map((exercise) => exercise.exerciseName)),
      ),
    ).toEqual(
      STARTER_PROGRAMS.map((program) =>
        program.days.map((day) => day.exercises.map((exercise) => exercise.exerciseName)),
      ),
    )

    const authored = STARTER_PROGRAMS[0]
    const firstDay = authored.days[0]
    const resolvedFirst = resolved[0]
    expect(resolvedFirst).not.toBe(authored)
    expect(resolvedFirst.scheduleDays).not.toBe(authored.scheduleDays)
    expect(resolvedFirst.days).not.toBe(authored.days)
    expect(resolvedFirst.days[0]).not.toBe(firstDay)
    expect(resolvedFirst.days[0].exercises).not.toBe(firstDay.exercises)
    expect(resolvedFirst.days[0].exercises[0]).not.toBe(firstDay.exercises[0])
  })

  it('returns no program for unknown, blank, or non-string slugs without throwing', () => {
    expect(resolveStarterProgram('not-a-real-program')).toBeUndefined()
    expect(resolveStarterProgram('')).toBeUndefined()
    expect(resolveStarterProgram('  not-a-real-program  ')).toBeUndefined()
    expect(() => resolveStarterProgram(null as unknown as string)).not.toThrow()
    expect(resolveStarterProgram(null as unknown as string)).toBeUndefined()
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
    const malformedDefinitions: unknown[] = [
      null,
      undefined,
      { ...source, cycleCount: 0 },
      { ...source, sessionDurationMin: 9 },
      { ...source, scheduleDays: null },
      { ...source, scheduleDays: [1, 3, 7] },
      { ...source, scheduleDays: [1, 3, 2.5] },
      { ...source, scheduleDays: [1, 3, Number.NaN] },
      { ...source, scheduleDays: [1, 1, 5] },
      { ...source, workoutsPerWeek: 2 },
      { ...source, days: null },
      { ...source, days: [null, ...source.days.slice(1)] },
      { ...source, days: [{ ...source.days[0], name: '   ' }, ...source.days.slice(1)] },
      {
        ...source,
        days: [{ ...source.days[0], exercises: null }, ...source.days.slice(1)],
      },
      {
        ...source,
        days: [{ ...source.days[0], exercises: [] }, ...source.days.slice(1)],
      },
      {
        ...source,
        days: [
          { ...source.days[0], exercises: [null, ...source.days[0].exercises.slice(1)] },
          ...source.days.slice(1),
        ],
      },
      {
        ...source,
        days: [
          { ...source.days[0], exercises: ['not-an-exercise', ...source.days[0].exercises.slice(1)] },
          ...source.days.slice(1),
        ],
      },
      withFirstPrescription({ targetSets: 0 }),
      withFirstPrescription({ targetReps: 0 }),
      withFirstPrescription({ restSeconds: 0 }),
      withFirstPrescription({ exerciseName: '   ' }),
      withFirstPrescription({ targetSets: 1.5 }),
      withFirstPrescription({ targetReps: Number.NaN }),
      withFirstPrescription({ restSeconds: Number.POSITIVE_INFINITY }),
    ]

    for (const definition of malformedDefinitions) {
      expect(resolveStarterProgramDefinition(asStarterDefinition(definition))).toBeNull()
    }
  })

  it('does not share mutable arrays between list calls or with the authored catalog', () => {
    const first = listStarterPrograms()
    const second = listStarterPrograms()
    const authoredSnapshot = structuredClone(STARTER_PROGRAMS)

    expect(first).not.toBe(second)
    expect(first[0]).not.toBe(second[0])
    expect(first[0].scheduleDays).not.toBe(second[0].scheduleDays)
    expect(first[0].days).not.toBe(second[0].days)
    expect(first[0].days[0].exercises).not.toBe(second[0].days[0].exercises)

    const mutableFirst = first[0] as unknown as {
      scheduleDays: number[]
      days: Array<{
        name: string
        exercises: Array<{
          exerciseName: string
          targetSets: number
          targetReps: number
          restSeconds: number
          exerciseId: string
        }>
      }>
    }
    mutableFirst.scheduleDays.reverse()
    mutableFirst.days.reverse()
    mutableFirst.days[0].exercises.reverse()
    mutableFirst.days[0].exercises[0].targetSets = 99

    expect(STARTER_PROGRAMS).toEqual(authoredSnapshot)
    expect(second).toEqual(listStarterPrograms())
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

import { beforeEach,describe,expect,it,vi } from 'vitest'

const { atomicDb, idControl } = await vi.hoisted(() => import('./testing/memoryDb'))

vi.mock('../db', async () =>
  (await import('./testing/memoryDb')).mockDbModule(await vi.importActual<typeof import('../db')>('../db')),
)

beforeEach(() => {
  idControl.make = null
})

import {
buildExerciseFeedbackRecord,
normalizeExerciseFeedbackPatch,exportHypertrophyOSBackup,listBodyMetrics,listProgressPhotos,normalizeHypertrophyOSBackup,parseHypertrophyOSBackupJson,restoreHypertrophyOSBackup
} from '../operations'
import { EXERCISES } from '../content'
import { DEFAULT_PLAN,DEFAULT_SETTINGS } from '../db'
import type {
ExerciseSet
} from '../../types'
import { loggedSet,portableCustomExercise,we,tpl,te,ATOMIC_EXERCISE_ID,atomicWorkoutRecord,atomicProgramRecord,atomicSet,atomicTransactionTables,backupSourceSnapshot,TINY_PNG_DATA_URL } from './testing/fixtures'

describe('HypertrophyOS JSON backup', () => {
  beforeEach(() => {
    atomicDb.reset()
  })

  function backupFixture() {
    return {
      app: 'HypertrophyOS',
      version: 1,
      exportedAt: 2000,
      data: {
        settings: {
          id: 'singleton',
          units: 'lb',
          defaultRestSeconds: 4000,
          bodyweightKg: 1200,
          onboardingCompletedAt: 1234,
        },
        planConfig: {
          id: 'singleton',
          workoutsPerWeek: 20,
          scheduleDays: [5, 1, 1, 99],
          sessionDurationMin: 5,
          experience: 'intermediate',
          trainingSplit: 'push_pull_legs',
          goal: 'build_muscle',
          fitnessDiscipline: 'powerlifting',
          exerciseVariability: 'balanced',
          focusExercisesEnabled: true,
          focusExerciseIds: ['  focus-a  ', 'focus-a', '', 'focus-b', 'focus-c', 'focus-d'],
          warmupSetsEnabled: true,
          circuitsSupersetsEnabled: false,
          timedIntervalsEnabled: true,
          cardioEnabled: true,
          stretchingEnabled: false,
          equipment: ['dumbbell', 'dumbbell', ' '],
          bodyweightOnly: false,
          focusMuscleTargets: [
            { muscleGroupId: 2, points: 3 },
            { muscleGroupId: 1, points: 4 },
            { muscleGroupId: 2, points: 1 },
            { muscleGroupId: 99, points: 1 },
          ],
          deprioritizedMuscleGroupIds: [1, 3, 3, 4, 5, 6, 7],
          limitationTags: ['avoid_impact', 'avoid_overhead', 'avoid_impact'],
          limitationNotes: '  cranky knee  ',
          loadingIncrementKg: 0.1,
          availableWeightsKg: [20, 20, -5, 30.1234, 1001],
          dumbbellWeightsKg: [10, 10, -1, 12.1234],
          kettlebellWeightsKg: [16, 24, 16],
          cableWeightsKg: [2.5, 5, 5],
          machineWeightsKg: [30, 40, 30],
          bandResistanceKg: [5, 5, -1, 7.1234],
          machineStationProfiles: [
            {
              id: 'station-row',
              name: '  Row station ',
              exerciseIds: ['machine-row', 'machine-row'],
              availableWeightsKg: [7.5, 12.5, 7.5],
              loadingIncrementKg: 1.25,
            },
          ],
          barWeightKg: 0.5,
          availablePlatesKg: [20, 20, -5, 101, 10.1234],
        },
        workouts: [
          {
            id: 'w_backup',
            name: 'Backup Workout',
            status: 'completed',
            source: 'manual',
            startedAt: 1000,
            completedAt: 1500,
          },
        ],
        workoutExercises: [
          {
            id: 'we_backup',
            workoutId: 'w_backup',
            exerciseId: EXERCISES[0].id,
            orderIndex: 0,
            isFocus: false,
            supersetGroup: null,
            targetSets: 3,
            targetReps: 10,
            targetWeightKg: null,
            minReps: 6,
            maxReps: 10,
            progressionMode: 'weight_first',
            restSeconds: 90,
            progressionAction: 'add_reps',
            progressionReasons: ['All sets met the target.'],
          },
        ],
        exerciseSets: [
          {
            id: 's_backup',
            workoutExerciseId: 'we_backup',
            setIndex: 0,
            reps: -5,
            weightKg: 60,
            durationS: null,
            distanceM: null,
            incline: null,
            resistance: null,
            isWarmup: false,
            note: 'felt good',
            multiplier: 0,
            rir: 15,
            hitFailure: true,
            loggedAt: 1500,
          },
        ],
        bodyMetrics: [
          {
            id: 'bm_backup',
            loggedAt: 900,
            bodyweightKg: 82,
            bodyFatPct: 101,
            chestCm: null,
            waistCm: 84,
            hipsCm: null,
            armCm: null,
            thighCm: null,
            note: 'check-in',
          },
        ],
      },
    }
  }

  it('rejects wrong-format, malformed, missing-required, and malformed optional backups', async () => {
    const wrongFormat = backupFixture()
    wrongFormat.app = 'OtherApp'
    expect(() => normalizeHypertrophyOSBackup(wrongFormat)).toThrow(/not a HypertrophyOS file/i)
    expect(() => parseHypertrophyOSBackupJson('{nope')).toThrow(/not valid JSON/i)

    for (const key of [
      'settings',
      'planConfig',
      'workouts',
      'workoutExercises',
      'exerciseSets',
      'bodyMetrics',
    ]) {
      const missing = backupFixture()
      delete (missing.data as Record<string, unknown>)[key]
      expect(() => normalizeHypertrophyOSBackup(missing)).toThrow(
        new RegExp(`backup\\.data\\.${key}`),
      )
    }

    const malformedOptional = backupFixture()
    ;(malformedOptional.data as Record<string, unknown>).progressPhotos = null
    expect(() => normalizeHypertrophyOSBackup(malformedOptional)).toThrow(
      /backup\.data\.progressPhotos must be an array/i,
    )

    const oldWorkout = atomicWorkoutRecord({ id: 'w-before-invalid-backup' })
    await atomicDb.workouts.put(oldWorkout)
    await expect(restoreHypertrophyOSBackup(JSON.stringify(wrongFormat))).rejects.toThrow(
      /not a HypertrophyOS file/i,
    )
    await expect(restoreHypertrophyOSBackup('{nope')).rejects.toThrow(/not valid JSON/i)
    expect(await atomicDb.workouts.toArray()).toEqual([oldWorkout])
    expect(atomicTransactionTables()).toEqual([])
  })

  it('round-trips an older backup with omitted optional arrays into current empty arrays', async () => {
    const restored = await restoreHypertrophyOSBackup(JSON.stringify(backupFixture()))
    expect(restored).toMatchObject({
      workoutsRestored: 1,
      workoutExercisesRestored: 1,
      setsRestored: 1,
      setSegmentsRestored: 0,
      bodyMetricsRestored: 1,
      progressPhotosRestored: 0,
      programsRestored: 0,
      templatesRestored: 0,
      customExercisesRestored: 0,
    })

    const exported = JSON.parse(await exportHypertrophyOSBackup()) as {
      version: number
      data: Record<string, unknown>
    }
    expect(exported.version).toBe(9)
    for (const key of [
      'exerciseSetSegments',
      'progressPhotos',
      'gymProfiles',
      'gymEquipment',
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
      'exerciseFeedback',
      'customExercises',
    ]) {
      expect(exported.data[key]).toEqual([])
    }
    expect(exported.data.workouts).toEqual([
      expect.objectContaining({ id: 'w_backup', source: 'manual' }),
    ])
    expect(exported.data.exerciseSets).toEqual([
      expect.objectContaining({ id: 's_backup', workoutExerciseId: 'we_backup' }),
    ])
  })

  it('orders every populated export array by its documented stable keys', async () => {
    await atomicDb.workouts.bulkPut([
      atomicWorkoutRecord({ id: 'w-started', startedAt: 100, completedAt: null }),
      atomicWorkoutRecord({ id: 'w-zero-b', startedAt: null, completedAt: null }),
      atomicWorkoutRecord({ id: 'w-completed', startedAt: null, completedAt: 100 }),
      atomicWorkoutRecord({ id: 'w-zero-a', startedAt: null, completedAt: null, generationReasons: undefined }),
    ])
    await atomicDb.workoutExercises.bulkPut([
      we({ id: 'we-z', workoutId: 'w-z', orderIndex: 0 }),
      { ...we({ id: 'we-c', workoutId: 'w-a', orderIndex: 1 }), selectionReasons: undefined },
      we({ id: 'we-a', workoutId: 'w-a', orderIndex: 2 }),
      we({ id: 'we-b', workoutId: 'w-a', orderIndex: 1 }),
    ])
    await atomicDb.exerciseSets.bulkPut([
      loggedSet({ id: 'set-last', workoutExerciseId: 'we-z', loggedAt: 20 }),
      loggedSet({ id: 'set-c', workoutExerciseId: 'we-b', setIndex: 1, loggedAt: 10 }),
      loggedSet({ id: 'set-a', workoutExerciseId: 'we-a', setIndex: 1, loggedAt: 10 }),
      loggedSet({ id: 'set-b', workoutExerciseId: 'we-a', setIndex: 1, loggedAt: 10 }),
    ])
    await atomicDb.exerciseSetSegments.bulkPut([
      { id: 'segment-c', exerciseSetId: 'set-b', segmentIndex: 0, reps: 4, weightKg: 20, partialReps: null, rir: null, hitFailure: false, restSeconds: null, loggedAt: 10 },
      { id: 'segment-b', exerciseSetId: 'set-a', segmentIndex: 1, reps: 4, weightKg: 20, partialReps: null, rir: null, hitFailure: false, restSeconds: null, loggedAt: 10 },
      { id: 'segment-z', exerciseSetId: 'set-a', segmentIndex: 0, reps: 4, weightKg: 20, partialReps: null, rir: null, hitFailure: false, restSeconds: null, loggedAt: 10 },
      { id: 'segment-a', exerciseSetId: 'set-a', segmentIndex: 0, reps: 4, weightKg: 20, partialReps: null, rir: null, hitFailure: false, restSeconds: null, loggedAt: 10 },
    ])
    await atomicDb.bodyMetrics.bulkPut([
      { id: 'bm-b', loggedAt: 10, bodyweightKg: 80, bodyFatPct: null, chestCm: null, waistCm: null, hipsCm: null, armCm: null, thighCm: null, note: null },
      { id: 'bm-c', loggedAt: 20, bodyweightKg: 80, bodyFatPct: null, chestCm: null, waistCm: null, hipsCm: null, armCm: null, thighCm: null, note: null },
      { id: 'bm-a', loggedAt: 10, bodyweightKg: 80, bodyFatPct: null, chestCm: null, waistCm: null, hipsCm: null, armCm: null, thighCm: null, note: null },
    ])
    await atomicDb.progressPhotos.bulkPut([
      { id: 'pp-b', takenAt: 10, pose: 'front', imageDataUrl: 'data:image/png;base64,b', note: null, createdAt: 1 },
      { id: 'pp-a', takenAt: 10, pose: 'front', imageDataUrl: 'data:image/png;base64,a', note: null, createdAt: 1 },
      { id: 'pp-c', takenAt: 20, pose: 'front', imageDataUrl: 'data:image/png;base64,c', note: null, createdAt: 1 },
    ])

    const gymProfile = (id: string, updatedAt: number, includeBand = true) => ({
      id,
      name: id,
      bodyweightOnly: false,
      loadingIncrementKg: 1,
      availableWeightsKg: [],
      dumbbellWeightsKg: [],
      kettlebellWeightsKg: [],
      cableWeightsKg: [],
      machineWeightsKg: [],
      ...(includeBand ? { bandResistanceKg: [5] } : {}),
      barWeightKg: 20,
      availablePlatesKg: [],
      createdAt: 1,
      updatedAt,
    })
    await atomicDb.gymProfiles.bulkPut([
      gymProfile('gp-b', 20),
      gymProfile('gp-c', 10),
      gymProfile('gp-a', 10, false),
    ])
    await atomicDb.gymEquipment.bulkPut([
      { id: 'ge-c', gymProfileId: 'gp-b', equipment: 'dumbbell' },
      { id: 'ge-b', gymProfileId: 'gp-a', equipment: 'dumbbell' },
      { id: 'ge-a', gymProfileId: 'gp-a', equipment: 'dumbbell' },
      { id: 'ge-d', gymProfileId: 'gp-a', equipment: 'machine' },
    ])
    await atomicDb.programs.bulkPut([
      atomicProgramRecord({ id: 'prog-b', updatedAt: 20 }),
      atomicProgramRecord({ id: 'prog-c', updatedAt: 10 }),
      atomicProgramRecord({ id: 'prog-a', updatedAt: 10 }),
    ])
    await atomicDb.workoutTemplates.bulkPut([
      tpl({ id: 'wt-b', updatedAt: 20 }),
      tpl({ id: 'wt-c', updatedAt: 10 }),
      tpl({ id: 'wt-a', updatedAt: 10 }),
    ])
    await atomicDb.templateExercises.bulkPut([
      te({ id: 'te-c', templateId: 'wt-b', orderIndex: 0 }),
      te({ id: 'te-b', templateId: 'wt-a', orderIndex: 1 }),
      te({ id: 'te-a', templateId: 'wt-a', orderIndex: 1 }),
      te({ id: 'te-d', templateId: 'wt-a', orderIndex: 2 }),
    ])
    await atomicDb.programCycleOverrides.bulkPut([
      { id: 'pco-d', programId: 'prog-b', cycleIndex: 1, templateExerciseId: 'te-b' },
      { id: 'pco-c', programId: 'prog-a', cycleIndex: 1, templateExerciseId: 'te-b' },
      { id: 'pco-b', programId: 'prog-a', cycleIndex: 1, templateExerciseId: 'te-a' },
      { id: 'pco-a', programId: 'prog-a', cycleIndex: 1, templateExerciseId: 'te-a' },
    ])
    await atomicDb.exerciseFeedback.bulkPut([
      { id: 'feedback-z', exerciseId: 'exercise-z', rating: null, recommendation: null, updatedAt: 20 },
      { id: 'feedback-b', exerciseId: 'exercise-b', rating: null, recommendation: null, updatedAt: 10 },
      { id: 'feedback-a', exerciseId: 'exercise-a', rating: null, recommendation: null, updatedAt: 10 },
    ])
    await atomicDb.customExercises.bulkPut([
      portableCustomExercise('custom_export_b'),
      portableCustomExercise('custom_export_a'),
    ])

    const exported = JSON.parse(await exportHypertrophyOSBackup()) as {
      data: Record<string, unknown>
    }
    const ids = (key: string) => (exported.data[key] as { id: string }[]).map((row) => row.id)

    expect(exported.data.settings).toEqual(DEFAULT_SETTINGS)
    expect(exported.data.planConfig).toEqual(DEFAULT_PLAN)
    expect(ids('workouts')).toEqual(['w-zero-a', 'w-zero-b', 'w-completed', 'w-started'])
    expect((exported.data.workouts as { id: string; generationReasons: string[] }[])[0]?.generationReasons).toEqual([])
    expect(ids('workoutExercises')).toEqual(['we-b', 'we-c', 'we-a', 'we-z'])
    expect((exported.data.workoutExercises as { id: string; selectionReasons: string[] }[])[1]?.selectionReasons).toEqual([])
    expect(ids('exerciseSets')).toEqual(['set-a', 'set-b', 'set-c', 'set-last'])
    expect(ids('exerciseSetSegments')).toEqual(['segment-a', 'segment-z', 'segment-b', 'segment-c'])
    expect(ids('bodyMetrics')).toEqual(['bm-a', 'bm-b', 'bm-c'])
    expect(ids('progressPhotos')).toEqual(['pp-a', 'pp-b', 'pp-c'])
    expect(ids('gymProfiles')).toEqual(['gp-a', 'gp-c', 'gp-b'])
    expect((exported.data.gymProfiles as { id: string; bandResistanceKg: number[] }[])[0]?.bandResistanceKg).toEqual([])
    expect(ids('gymEquipment')).toEqual(['ge-a', 'ge-b', 'ge-d', 'ge-c'])
    expect(ids('programs')).toEqual(['prog-a', 'prog-c', 'prog-b'])
    expect(ids('workoutTemplates')).toEqual(['wt-a', 'wt-c', 'wt-b'])
    expect(ids('templateExercises')).toEqual(['te-a', 'te-b', 'te-d', 'te-c'])
    expect(ids('programCycleOverrides')).toEqual(['pco-a', 'pco-b', 'pco-c', 'pco-d'])
    expect(ids('exerciseFeedback')).toEqual(['feedback-a', 'feedback-b', 'feedback-z'])
    expect(ids('customExercises')).toEqual(['custom_export_a', 'custom_export_b'])
  })

  it('round-trips canonical long notes on their exact warm-up and working-set records', async () => {
    const workout = atomicWorkoutRecord({
      id: 'w-note-backup',
      status: 'completed',
      completedAt: 1_700_000_100_000,
    })
    const firstSlot = we({
      id: 'we-note-backup-a',
      workoutId: workout.id,
      exerciseId: EXERCISES[0].id,
      orderIndex: 0,
    })
    const secondSlot = we({
      id: 'we-note-backup-b',
      workoutId: workout.id,
      exerciseId: EXERCISES[1].id,
      orderIndex: 1,
    })
    const longNote = `First line.\n${'Keep the same setup. '.repeat(250)}Final line.`
    const sourceSets = [
      loggedSet({
        id: 'set-note-backup-warmup',
        workoutExerciseId: firstSlot.id,
        setIndex: 0,
        reps: 5,
        weightKg: 40,
        setType: 'warmup',
        isWarmup: true,
        note: '  warm-up shoulder cue  ',
        loggedAt: 1_700_000_000_001,
      }),
      loggedSet({
        id: 'set-note-backup-working',
        workoutExerciseId: firstSlot.id,
        setIndex: 1,
        note: `  ${longNote}  `,
        loggedAt: 1_700_000_000_002,
      }),
      loggedSet({
        id: 'set-note-backup-other',
        workoutExerciseId: secondSlot.id,
        setIndex: 0,
        note: '   ',
        loggedAt: 1_700_000_000_003,
      }),
    ]
    await atomicDb.workouts.put(workout)
    await atomicDb.workoutExercises.bulkPut([firstSlot, secondSlot])
    await atomicDb.exerciseSets.bulkPut(sourceSets)

    const text = await exportHypertrophyOSBackup()
    const exported = JSON.parse(text) as { data: { exerciseSets: ExerciseSet[] } }
    expect(exported.data.exerciseSets.map((set) => [set.id, set.note])).toEqual([
      ['set-note-backup-warmup', 'warm-up shoulder cue'],
      ['set-note-backup-working', longNote],
      ['set-note-backup-other', null],
    ])
    expect(await atomicDb.exerciseSets.toArray()).toEqual(sourceSets)

    await restoreHypertrophyOSBackup(text)
    const restored = (await atomicDb.exerciseSets.toArray()).sort((a, b) =>
      String(a.id).localeCompare(String(b.id)),
    )
    expect(restored.map((set) => ({
      id: set.id,
      workoutExerciseId: set.workoutExerciseId,
      setIndex: set.setIndex,
      isWarmup: set.isWarmup,
      note: set.note,
    }))).toEqual([
      {
        id: 'set-note-backup-other',
        workoutExerciseId: secondSlot.id,
        setIndex: 0,
        isWarmup: false,
        note: null,
      },
      {
        id: 'set-note-backup-warmup',
        workoutExerciseId: firstSlot.id,
        setIndex: 0,
        isWarmup: true,
        note: 'warm-up shoulder cue',
      },
      {
        id: 'set-note-backup-working',
        workoutExerciseId: firstSlot.id,
        setIndex: 1,
        isWarmup: false,
        note: longNote,
      },
    ])
  })

  it('keeps future source rows in the backup while excluding them from current body views', async () => {
    const asOf = Date.now()
    const future = asOf + 60_000
    const fixture = v4ProgramFixture() as ReturnType<typeof v4ProgramFixture> & {
      data: Record<string, unknown>
    }
    const bodyMetrics = fixture.data.bodyMetrics as Record<string, unknown>[]
    bodyMetrics.push({
      ...(bodyMetrics[0] as Record<string, unknown>),
      id: 'bm_latest',
      loggedAt: asOf - 1,
      bodyweightKg: 83,
    })
    bodyMetrics.push({
      ...(bodyMetrics[0] as Record<string, unknown>),
      id: 'bm_future',
      loggedAt: future,
      bodyweightKg: 999,
    })
    const progressPhotos = fixture.data.progressPhotos as Record<string, unknown>[]
    progressPhotos.push({
      ...(progressPhotos[0] as Record<string, unknown>),
      id: 'pp_future',
      takenAt: future,
      createdAt: future,
    })
    const workouts = fixture.data.workouts as Record<string, unknown>[]
    workouts.push({
      ...(workouts[0] as Record<string, unknown>),
      id: 'w_future',
      name: 'Future Workout',
      startedAt: future,
      completedAt: future + 1,
    })
    const workoutExercises = fixture.data.workoutExercises as Record<string, unknown>[]
    workoutExercises.push({
      ...(workoutExercises[0] as Record<string, unknown>),
      id: 'we_future',
      workoutId: 'w_future',
    })
    const exerciseSets = fixture.data.exerciseSets as Record<string, unknown>[]
    exerciseSets.push({
      ...(exerciseSets[0] as Record<string, unknown>),
      id: 's_future',
      workoutExerciseId: 'we_future',
      loggedAt: future,
      weightKg: 999,
    })

    await restoreHypertrophyOSBackup(JSON.stringify(fixture))

    expect((await listBodyMetrics(asOf)).map((metric) => metric.id)).not.toContain('bm_future')
    expect((await listProgressPhotos(asOf)).map((photo) => photo.id)).not.toContain('pp_future')
    expect(await atomicDb.settings.get('singleton')).toMatchObject({ bodyweightKg: 83 })

    const exported = JSON.parse(await exportHypertrophyOSBackup()) as {
      data: Record<string, Array<Record<string, unknown>>>
    }
    expect(exported.data.bodyMetrics.map((metric) => metric.id)).toContain('bm_future')
    expect(exported.data.progressPhotos.map((photo) => photo.id)).toContain('pp_future')
    expect(exported.data.workouts.map((workout) => workout.id)).toContain('w_future')
    expect(exported.data.exerciseSets.map((set) => set.id)).toContain('s_future')
  })

  it('normalizes source-of-truth backup data and clamps unsafe values', () => {
    const backup = normalizeHypertrophyOSBackup(backupFixture())
    expect(backup.data.settings.defaultRestSeconds).toBe(3600)
    expect(backup.data.settings.bodyweightKg).toBe(1000)
    expect(backup.data.settings.onboardingCompletedAt).toBe(1234)
    expect(backup.data.planConfig.workoutsPerWeek).toBe(14)
    expect(backup.data.planConfig.sessionDurationMin).toBe(10)
    expect(backup.data.planConfig.timedIntervalsEnabled).toBe(true)
    expect(backup.data.planConfig.cardioEnabled).toBe(true)
    expect(backup.data.planConfig.stretchingEnabled).toBe(false)
    expect(backup.data.planConfig.fitnessDiscipline).toBe('powerlifting')
    expect(backup.data.planConfig.equipment).toEqual(['dumbbell'])
    expect(backup.data.planConfig.scheduleDays).toEqual([1, 5])
    expect(backup.data.planConfig.focusMuscleTargets).toEqual([
      { muscleGroupId: 1, points: 2 },
      { muscleGroupId: 2, points: 3 },
    ])
    expect(backup.data.planConfig.focusExerciseIds).toEqual(['focus-a', 'focus-b', 'focus-c'])
    expect(backup.data.planConfig.deprioritizedMuscleGroupIds).toEqual([3, 4, 5, 6])
    expect(backup.data.planConfig.limitationTags).toEqual(['avoid_overhead', 'avoid_impact'])
    expect(backup.data.planConfig.limitationNotes).toBe('cranky knee')
    expect(backup.data.planConfig.loadingIncrementKg).toBe(0.25)
    expect(backup.data.planConfig.availableWeightsKg).toEqual([20, 30.123])
    expect(backup.data.planConfig.dumbbellWeightsKg).toEqual([10, 12.123])
    expect(backup.data.planConfig.kettlebellWeightsKg).toEqual([16, 24])
    expect(backup.data.planConfig.cableWeightsKg).toEqual([2.5, 5])
    expect(backup.data.planConfig.machineWeightsKg).toEqual([30, 40])
    expect(backup.data.planConfig.bandResistanceKg).toEqual([5, 7.123])
    expect(backup.data.planConfig.machineStationProfiles).toEqual([{
      id: 'station-row',
      name: 'Row station',
      exerciseIds: ['machine-row'],
      availableWeightsKg: [7.5, 12.5],
      loadingIncrementKg: 1.25,
    }])
    expect(backup.data.planConfig.barWeightKg).toBe(1)
    expect(backup.data.planConfig.availablePlatesKg).toEqual([20, 10.123])
    expect(backup.data.workouts[0].programId).toBeNull()
    expect(backup.data.workouts[0].programTemplateId).toBeNull()
    expect(backup.data.workouts[0].programCycleIndex).toBeNull()
    expect(backup.data.workouts[0].generationReasons).toEqual([])
    expect(backup.data.workoutExercises[0].progressionAction).toBe('add_reps')
    expect(backup.data.workoutExercises[0].progressionReasons).toEqual(['All sets met the target.'])
    expect(backup.data.workoutExercises[0].selectionReasons).toEqual([])
    expect(backup.data.workoutExercises[0].targetRir).toBeNull()
    expect(backup.data.workoutExercises[0].targetDurationS).toBeNull()
    expect(backup.data.workoutExercises[0].minReps).toBe(6)
    expect(backup.data.workoutExercises[0].maxReps).toBe(10)
    expect(backup.data.workoutExercises[0].progressionMode).toBe('weight_first')
    expect(backup.data.workoutExercises[0].setType).toBeNull() // absent on older backups
    expect(backup.data.workoutExercises[0].tempoNotes).toBeNull() // absent on older backups
    expect(backup.data.workoutExercises[0].roundDurationsS).toBeNull()
    expect(backup.data.workoutExercises[0].roundRestSeconds).toBeNull()
    expect(backup.data.workoutExercises[0].warmupSets).toBeNull()
    expect(backup.data.exerciseSets[0].reps).toBeNull()
    expect(backup.data.exerciseSets[0].partialReps).toBeNull() // absent on older backups
    expect(backup.data.exerciseSets[0].setType).toBe('normal') // inferred from legacy warm-up/duration fields
    expect(backup.data.exerciseSets[0].multiplier).toBe(1)
    expect(backup.data.exerciseSets[0].rir).toBe(10)
    expect(backup.data.exerciseSets[0].hitFailure).toBe(true)
    expect(backup.data.bodyMetrics[0].bodyFatPct).toBe(100)

    const withPartial = backupFixture()
    Object.assign(withPartial.data.exerciseSets[0], { partialReps: 2.6 })
    expect(normalizeHypertrophyOSBackup(withPartial).data.exerciseSets[0].partialReps).toBe(3)

    const withBackoff = backupFixture()
    Object.assign(withBackoff.data.exerciseSets[0], { setType: 'backoff' })
    expect(normalizeHypertrophyOSBackup(withBackoff).data.exerciseSets[0]).toMatchObject({
      setType: 'backoff',
      isWarmup: false,
    })

    const withPlannedAmrap = backupFixture()
    Object.assign(withPlannedAmrap.data.workoutExercises[0], { setType: 'amrap' })
    expect(normalizeHypertrophyOSBackup(withPlannedAmrap).data.workoutExercises[0].setType).toBe('amrap')

    const withPlannedDrop = backupFixture()
    Object.assign(withPlannedDrop.data.workoutExercises[0], { setType: 'drop' })
    expect(normalizeHypertrophyOSBackup(withPlannedDrop).data.workoutExercises[0].setType).toBe('drop')
  })

  it('normalizes a timed logged-set backup and clears strength-only fields', () => {
    const fixture = backupFixture()
    Object.assign(fixture.data.exerciseSets[0], {
      reps: 10,
      weightKg: 60,
      durationS: 30,
      partialReps: 2.6,
      rir: 5,
      multiplier: 2,
      setType: null,
    })

    expect(normalizeHypertrophyOSBackup(fixture).data.exerciseSets[0]).toMatchObject({
      setType: 'timed',
      isWarmup: false,
      reps: null,
      weightKg: null,
      durationS: 30,
      partialReps: null,
      rir: null,
      multiplier: 2,
    })
  })

  it.each([
    ['drop', { setType: 'drop', isWarmup: true }, /warm-up.*drop/i],
    ['myo', { setType: 'myo', isWarmup: true }, /warm-up.*myo/i],
    ['timed drop', { setType: 'drop', durationS: 30 }, /timed.*drop/i],
    ['timed myo', { setType: 'myo', durationS: 30 }, /timed.*myo/i],
  ])('rejects a backup set that is both %s and incompatible', (_label, patch, error) => {
    const fixture = backupFixture()
    Object.assign(fixture.data.exerciseSets[0], patch)

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(error)
  })

  it('is idempotent and does not mutate an already-normalized current backup', () => {
    const once = normalizeHypertrophyOSBackup(v8CycleReplacementFixture())
    const snapshot = structuredClone(once)

    const twice = normalizeHypertrophyOSBackup(once)

    expect(twice).toEqual(once)
    expect(once).toEqual(snapshot)
  })

  it.each([
    ['settings singleton', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.settings as Record<string, unknown>).id = 'not-singleton'
    }],
    ['plan singleton', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).id = 'not-singleton'
    }],
    ['workout', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.workouts[0] as Record<string, unknown>).id = '   '
    }],
    ['workout exercise', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.workoutExercises[0] as Record<string, unknown>).id = '   '
    }],
    ['exercise set', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.exerciseSets[0] as Record<string, unknown>).id = '   '
    }],
    ['body metric', () => backupFixture(), (fixture: ReturnType<typeof backupFixture>) => {
      ;(fixture.data.bodyMetrics[0] as Record<string, unknown>).id = '   '
    }],
    ['progress photo', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.progressPhotos as Record<string, unknown>[])[0].id = '   '
    }],
    ['gym profile', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.gymProfiles as Record<string, unknown>[])[0].id = '   '
    }],
    ['gym equipment', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.gymEquipment as Record<string, unknown>[])[0].id = '   '
    }],
    ['program', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].id = '   '
    }],
    ['workout template', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].id = '   '
    }],
    ['template exercise', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.templateExercises as Record<string, unknown>[])[0].id = '   '
    }],
    ['program cycle override', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programCycleOverrides as Record<string, unknown>[])[0].id = '   '
    }],
    ['exercise feedback', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.exerciseFeedback as Record<string, unknown>[])[0].id = '   '
    }],
    ['custom exercise', () => v8CycleReplacementFixture(), (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0].id = '   '
    }],
  ])('rejects an invalid required %s id', (_label, makeFixture, mutate) => {
    const fixture = makeFixture()
    mutate(fixture as never)
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/id|singleton/i)
  })

  it.each([
    ['settings units', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.settings as Record<string, unknown>).units = 'stone'
    }],
    ['plan experience', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).experience = 'elite'
    }],
    ['plan split', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).trainingSplit = 'bro_split'
    }],
    ['plan goal', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).goal = 'invalid_goal'
    }],
    ['plan variability', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).exerciseVariability = 'chaotic'
    }],
    ['plan fitness discipline', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).fitnessDiscipline = 'cross_training'
    }],
    ['workout status', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workouts as Record<string, unknown>[])[0].status = 'deleted'
    }],
    ['workout source', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workouts as Record<string, unknown>[])[0].source = 'cloud'
    }],
    ['slot progression action', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workoutExercises as Record<string, unknown>[])[0].progressionAction = 'jump_load'
    }],
    ['slot progression mode', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workoutExercises as Record<string, unknown>[])[0].progressionMode = 'linear'
    }],
    ['logged set type', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.exerciseSets as Record<string, unknown>[])[0].setType = 'cluster'
    }],
    ['template source', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].source = 'cloud'
    }],
    ['program status', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].status = 'paused'
    }],
    ['program source', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].source = 'cloud'
    }],
    ['program deload mode', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].deloadMode = 'middle_cycle'
    }],
    ['feedback recommendation', (fixture: ReturnType<typeof v8CycleReplacementFixture>) => {
      ;(fixture.data.exerciseFeedback as Record<string, unknown>[])[0].recommendation = 'sometimes'
    }],
  ])('rejects an unsupported %s enum', (_label, mutate) => {
    const fixture = v8CycleReplacementFixture()
    mutate(fixture)
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/unsupported|must be one/i)
  })

  it('canonicalizes an unsupported progress-photo pose to the documented other bucket', () => {
    const fixture = v8CycleReplacementFixture()
    ;(fixture.data.progressPhotos as Record<string, unknown>[])[0].pose = 'three-quarter'

    expect(normalizeHypertrophyOSBackup(fixture).data.progressPhotos[0].pose).toBe('other')
  })

  it('rejects non-string plan equipment instead of coercing it into a runtime label', () => {
    const fixture = backupFixture()
    ;(fixture.data.planConfig as Record<string, unknown>).equipment = ['dumbbell', { bad: true }]

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/equipment\[1\].*string/i)
  })

  it('clears a non-positive timed target instead of leaking a zero-duration slot', () => {
    const fixture = v8CycleReplacementFixture()
    ;(fixture.data.workoutExercises as Record<string, unknown>[])[0].targetDurationS = 0
    ;(fixture.data.templateExercises as Record<string, unknown>[])[0].targetDurationS = 0
    ;(fixture.data.programCycleOverrides as Record<string, unknown>[])[0].targetDurationS = 0

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].targetDurationS).toBeNull()
    expect(backup.data.workoutExercises[0].progressionMode).toBe('weight_first')
    expect(backup.data.templateExercises[0].targetDurationS).toBeNull()
    expect(backup.data.programCycleOverrides[0].targetDurationS).toBeNull()
  })

  it('normalizes durable exercise feedback records', () => {
    expect(normalizeExerciseFeedbackPatch({ rating: 8, recommendation: 'exclude' })).toEqual({
      rating: 5,
      recommendation: 'exclude',
      restSeconds: null,
    })
    expect(normalizeExerciseFeedbackPatch({ rating: -2, recommendation: 'unknown' as never })).toEqual({
      rating: null,
      recommendation: null,
      restSeconds: null,
    })
    expect(normalizeExerciseFeedbackPatch({ restSeconds: 91.4 })).toMatchObject({ restSeconds: 91 })
    expect(normalizeExerciseFeedbackPatch({ restSeconds: -1 })).toMatchObject({ restSeconds: null })

    expect(
      buildExerciseFeedbackRecord(
        '  bench-press  ',
        { rating: 4.4, recommendation: 'more', restSeconds: 120.6 },
        { now: 2000 },
      ),
    ).toEqual({
      id: 'feedback:bench-press',
      exerciseId: 'bench-press',
      rating: 4,
      recommendation: 'more',
      restSeconds: 121,
      createdAt: 2000,
      updatedAt: 2000,
    })
  })

  it('defaults missing feedback rest targets in older backups and bounds new ones', () => {
    const legacy = backupFixture()
    Object.assign(legacy.data, {
      exerciseFeedback: [
        {
          id: 'legacy-feedback-id',
          exerciseId: 'bench-press',
          rating: 4,
          recommendation: null,
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
    })
    expect(normalizeHypertrophyOSBackup(legacy).data.exerciseFeedback[0].restSeconds).toBeNull()

    const current = backupFixture()
    Object.assign(current.data, {
      exerciseFeedback: [
        {
          id: 'current-feedback-id',
          exerciseId: 'bench-press',
          rating: null,
          recommendation: null,
          restSeconds: 120.6,
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
    })
    expect(normalizeHypertrophyOSBackup(current).data.exerciseFeedback[0].restSeconds).toBe(121)
  })

  it('normalizes and bounds generated or authored warm-up prescriptions', () => {
    const fixture = backupFixture()
    const row = fixture.data.workoutExercises[0] as Record<string, unknown>
    row.warmupSets = [
      { reps: 4.4, weightKg: -5 },
      { reps: 2, weightKg: 30 },
      { reps: 1, weightKg: 40 },
    ]

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].warmupSets).toEqual([
      { reps: 4, weightKg: null },
      { reps: 2, weightKg: 30 },
      { reps: 1, weightKg: 40 },
    ])
  })

  it('restores optional per-round timed schedules while keeping old rows compatible', () => {
    const fixture = backupFixture()
    const row = fixture.data.workoutExercises[0] as Record<string, unknown>
    row.targetDurationS = 30
    row.roundDurationsS = [30, 45.4, 60]
    row.roundRestSeconds = [15, 20.4, 0]

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].roundDurationsS).toEqual([30, 45, 60])
    expect(backup.data.workoutExercises[0].roundRestSeconds).toEqual([15, 20, 0])
  })

  it('restores target RIR with legacy defaults and timed-slot clearing', () => {
    const fixture = backupFixture()
    const row = fixture.data.workoutExercises[0] as Record<string, unknown>
    row.targetRir = 12

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].targetRir).toBe(10)

    row.targetDurationS = 30
    const timed = normalizeHypertrophyOSBackup(fixture)
    expect(timed.data.workoutExercises[0].targetRir).toBeNull()
    expect(timed.data.workoutExercises[0].progressionMode).toBeNull()
  })

  it('restores trimmed tempo notes and clears them for timed slots', () => {
    const fixture = backupFixture()
    const row = fixture.data.workoutExercises[0] as Record<string, unknown>
    row.tempoNotes = ' 3-1-1 '

    const backup = normalizeHypertrophyOSBackup(fixture)
    expect(backup.data.workoutExercises[0].tempoNotes).toBe('3-1-1')

    row.targetDurationS = 30
    const timed = normalizeHypertrophyOSBackup(fixture)
    expect(timed.data.workoutExercises[0].tempoNotes).toBeNull()
  })

  it('fills effort fields when restoring older backups', () => {
    const fixture = backupFixture()
    delete (fixture.data.exerciseSets[0] as Record<string, unknown>).rir
    delete (fixture.data.exerciseSets[0] as Record<string, unknown>).hitFailure

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.exerciseSets[0].rir).toBeNull()
    expect(backup.data.exerciseSets[0].hitFailure).toBe(false)
  })

  it('fills progression explanation fields when restoring older workout slots', () => {
    const fixture = backupFixture()
    delete (fixture.data.workoutExercises[0] as Record<string, unknown>).progressionAction
    delete (fixture.data.workoutExercises[0] as Record<string, unknown>).progressionReasons

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.workoutExercises[0].progressionAction).toBeNull()
    expect(backup.data.workoutExercises[0].progressionReasons).toEqual([])
  })

  it('fills newer plan flags when restoring older backups', () => {
    const fixture = backupFixture()
    delete (fixture.data.planConfig as Record<string, unknown>).timedIntervalsEnabled
    delete (fixture.data.planConfig as Record<string, unknown>).cardioEnabled
    delete (fixture.data.planConfig as Record<string, unknown>).stretchingEnabled
    delete (fixture.data.planConfig as Record<string, unknown>).scheduleDays
    delete (fixture.data.planConfig as Record<string, unknown>).focusMuscleTargets
    delete (fixture.data.planConfig as Record<string, unknown>).focusExerciseIds
    delete (fixture.data.planConfig as Record<string, unknown>).deprioritizedMuscleGroupIds
    delete (fixture.data.planConfig as Record<string, unknown>).fitnessDiscipline
    delete (fixture.data.planConfig as Record<string, unknown>).limitationTags
    delete (fixture.data.planConfig as Record<string, unknown>).limitationNotes
    delete (fixture.data.planConfig as Record<string, unknown>).loadingIncrementKg
    delete (fixture.data.planConfig as Record<string, unknown>).availableWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).dumbbellWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).kettlebellWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).cableWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).machineWeightsKg
    delete (fixture.data.planConfig as Record<string, unknown>).bandResistanceKg
    delete (fixture.data.planConfig as Record<string, unknown>).barWeightKg
    delete (fixture.data.planConfig as Record<string, unknown>).availablePlatesKg

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.planConfig.timedIntervalsEnabled).toBe(false)
    expect(backup.data.planConfig.cardioEnabled).toBe(false)
    expect(backup.data.planConfig.stretchingEnabled).toBe(false)
    expect(backup.data.planConfig.scheduleDays).toEqual([1, 3, 5, 6])
    expect(backup.data.planConfig.focusMuscleTargets).toEqual([])
    expect(backup.data.planConfig.focusExerciseIds).toEqual([])
    expect(backup.data.planConfig.deprioritizedMuscleGroupIds).toEqual([])
    expect(backup.data.planConfig.fitnessDiscipline).toBe('general_fitness')
    expect(backup.data.planConfig.limitationTags).toEqual([])
    expect(backup.data.planConfig.limitationNotes).toBeNull()
    expect(backup.data.planConfig.loadingIncrementKg).toBe(2.5)
    expect(backup.data.planConfig.availableWeightsKg).toEqual([])
    expect(backup.data.planConfig.dumbbellWeightsKg).toEqual([])
    expect(backup.data.planConfig.kettlebellWeightsKg).toEqual([])
    expect(backup.data.planConfig.cableWeightsKg).toEqual([])
    expect(backup.data.planConfig.machineWeightsKg).toEqual([])
    expect(backup.data.planConfig.bandResistanceKg).toEqual([])
    expect(backup.data.planConfig.barWeightKg).toBe(20)
    expect(backup.data.planConfig.availablePlatesKg).toEqual([25, 20, 15, 10, 5, 2.5, 1.25])
    expect(backup.data.planConfig.activeGymProfileId).toBeNull()
  })

  it('rejects backups with broken parent-child links', () => {
    const fixture = backupFixture()
    fixture.data.exerciseSets[0].workoutExerciseId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing workout exercise/i)
  })

  it('reports invalid JSON clearly', () => {
    expect(() => parseHypertrophyOSBackupJson('{nope')).toThrow(/not valid JSON/i)
  })

  // --- Templates (backup v2) ---
  function v2Fixture() {
    const f = backupFixture() as ReturnType<typeof backupFixture> & {
      version: number
      data: Record<string, unknown>
    }
    f.version = 2
    f.data.workoutTemplates = [
      {
        id: 'wt_1',
        name: 'Push Day',
        notes: null,
        source: 'from_workout',
        sourceWorkoutId: 'w_backup',
        programId: null,
        programOrderIndex: null,
        createdAt: 1000,
        updatedAt: 2000,
      },
    ]
    f.data.templateExercises = [
      {
        id: 'te_1',
        templateId: 'wt_1',
        exerciseId: EXERCISES[0].id,
        orderIndex: 0,
        isFocus: false,
        supersetGroup: null,
        targetSets: 3,
        targetReps: 10,
        targetWeightKg: -5, // hand-edited bad value; must sanitize to null
        restSeconds: 90,
      },
    ]
    return f
  }

  function v3Fixture() {
    const f = v2Fixture()
    f.version = 3
    ;(f.data.planConfig as Record<string, unknown>).activeGymProfileId = 'gp_1'
    f.data.gymProfiles = [
      {
        id: 'gp_1',
        name: '  Home  ',
        bodyweightOnly: false,
        loadingIncrementKg: 1,
        availableWeightsKg: [20, 20, -5, 30.1234],
        dumbbellWeightsKg: [12.5, 10, 10],
        kettlebellWeightsKg: [16, -1, 24],
        cableWeightsKg: [2.5, 5, 5],
        machineWeightsKg: [30, 30, 40],
        bandResistanceKg: [5, 10, 5],
        barWeightKg: 15,
        availablePlatesKg: [25, 25, 10, -1],
        createdAt: 1000,
        updatedAt: 2000,
      },
    ]
    f.data.gymEquipment = [
      { id: 'ge_2', gymProfileId: 'gp_1', equipment: 'machine' },
      { id: 'ge_1', gymProfileId: 'gp_1', equipment: 'dumbbell' },
    ]
    return f
  }

  function v4Fixture() {
    const f = v3Fixture()
    f.version = 4
    f.data.progressPhotos = [
      {
        id: 'pp_1',
        takenAt: 2100,
        pose: 'front',
        imageDataUrl: TINY_PNG_DATA_URL,
        note: '  start  ',
        createdAt: 2200,
      },
    ]
    return f
  }

  function v4ProgramFixture() {
    const f = v4Fixture()
    f.data.programs = [
      {
        id: 'prog_1',
        name: '  Strength Block  ',
        notes: '  base  ',
        status: 'active',
        source: 'manual',
        cycleCount: 8,
        currentCycleIndex: 2,
        currentTemplateIndex: 0,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 60,
        trainingSplit: 'upper_lower',
        goal: 'strength',
        focusMuscleTargets: [],
        deprioritizedMuscleGroupIds: [],
        focusExerciseIds: [],
        gymProfileId: 'gp_1',
        deloadMode: 'last_cycle',
        createdAt: 3000,
        updatedAt: 4000,
      },
    ]
    ;(f.data.workoutTemplates as Record<string, unknown>[])[0].programId = 'prog_1'
    ;(f.data.workoutTemplates as Record<string, unknown>[])[0].programOrderIndex = 0
    ;(f.data.workouts as Record<string, unknown>[])[0].source = 'program'
    ;(f.data.workouts as Record<string, unknown>[])[0].programId = 'prog_1'
    ;(f.data.workouts as Record<string, unknown>[])[0].programTemplateId = 'wt_1'
    ;(f.data.workouts as Record<string, unknown>[])[0].programCycleIndex = 2
    f.data.programCycleOverrides = [
      {
        id: 'pco_1',
        programId: 'prog_1',
        cycleIndex: 2,
        templateExerciseId: 'te_1',
        targetSets: 4,
        targetReps: 8,
        targetWeightKg: 65,
        setType: null,
        minReps: null,
        maxReps: null,
        progressionMode: null,
        tempoNotes: null,
        targetRir: null,
        targetDurationS: null,
        roundDurationsS: null,
        roundRestSeconds: null,
        restSeconds: 120,
        createdAt: 5000,
        updatedAt: 6000,
      },
    ]
    return f
  }

  function v5FeedbackFixture() {
    const f = v4ProgramFixture() as ReturnType<typeof v4ProgramFixture> & {
      data: Record<string, unknown>
    }
    f.version = 5
    f.data.exerciseFeedback = [
      {
        id: `feedback:${EXERCISES[0].id}`,
        exerciseId: EXERCISES[0].id,
        rating: 4,
        recommendation: 'more',
        restSeconds: null,
        createdAt: 5000,
        updatedAt: 6000,
      },
    ]
    return f
  }

  function v6CustomFixture() {
    const f = v5FeedbackFixture()
    f.version = 6
    f.data.customExercises = [
      {
        id: 'custom_landmine_press',
        name: '  Landmine Press  ',
        force: 'push',
        level: 'intermediate',
        mechanic: 'compound',
        equipment: 'landmine',
        category: 'strength',
        instructions: ['  Brace your trunk. ', 'Press upward.'],
        images: [],
        muscles: [
          { muscleGroupId: 2, role: 'primary', weight: 1 },
          { muscleGroupId: 1, role: 'secondary', weight: 0.5 },
        ],
        isCustom: true,
        source: 'user',
      },
    ]
    return f
  }

  function v7ExplainabilityFixture() {
    const f = v6CustomFixture()
    f.version = 7
    ;(f.data.workouts as Record<string, unknown>[])[0].generationReasons = [
      'Built for Push Day using the split and current recovery.',
    ]
    ;(f.data.workoutExercises as Record<string, unknown>[])[0].selectionReasons = [
      'Primary mover for Chest.',
    ]
    return f
  }

  function v8CycleReplacementFixture() {
    const f = v7ExplainabilityFixture()
    f.version = 8
    ;(f.data.programCycleOverrides as Record<string, unknown>[])[0].exerciseId = EXERCISES[1].id
    return f
  }

  function v9SetSegmentsFixture() {
    const f = v8CycleReplacementFixture()
    f.version = 9
    const parent = (f.data.exerciseSets as Record<string, unknown>[])[0]
    parent.reps = 10
    parent.setType = 'drop'
    ;(f.data as Record<string, unknown>).exerciseSetSegments = [
      {
        id: 'segment_backup',
        exerciseSetId: parent.id,
        segmentIndex: 0,
        reps: 6,
        weightKg: 40,
        partialReps: 2,
        rir: 0,
        hitFailure: true,
        restSeconds: 10,
        loggedAt: 1500,
      },
    ]
    return f
  }

  it.each([
    ['a saved-from-workout template without a usable source id', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].sourceWorkoutId = '   '
      return fixture
    }, /sourceWorkoutId|missing.*source workout/i],
    ['a saved-from-workout template with a null source id', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].sourceWorkoutId = null
      return fixture
    }, /sourceWorkoutId|missing.*source workout/i],
    ['a manual template carrying saved-workout provenance', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].source = 'manual'
      return fixture
    }, /non-workout.*source provenance/i],
    ['a standalone template carrying a program order', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].programOrderIndex = 0
      return fixture
    }, /standalone.*program order/i],
    ['a standalone template marked as a program rest day', () => {
      const fixture = v2Fixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].isRestDay = true
      return fixture
    }, /standalone.*rest day/i],
    ['a program-owned template without an order', () => {
      const fixture = v4ProgramFixture()
      ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].programOrderIndex = null
      return fixture
    }, /program template.*order index/i],
  ])('rejects $0', (_label, makeFixture, error) => {
    expect(() => normalizeHypertrophyOSBackup(makeFixture())).toThrow(error)
  })

  it('preserves saved-workout provenance after an unfinished source workout was discarded', () => {
    const fixture = v2Fixture()
    ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].sourceWorkoutId = 'discarded-workout'

    expect(normalizeHypertrophyOSBackup(fixture).data.workoutTemplates[0].sourceWorkoutId)
      .toBe('discarded-workout')
  })

  it('accepts a non-workout template without source-workout provenance', () => {
    const fixture = v2Fixture()
    const template = (fixture.data.workoutTemplates as Record<string, unknown>[])[0]!
    template.source = 'manual'
    template.sourceWorkoutId = null

    expect(normalizeHypertrophyOSBackup(fixture).data.workoutTemplates[0]).toMatchObject({
      source: 'manual',
      sourceWorkoutId: null,
    })
  })

  it('restores v3 gym profiles and validates the active plan link', () => {
    const backup = normalizeHypertrophyOSBackup(v3Fixture())
    expect(backup.version).toBe(9)
    expect(backup.data.planConfig.activeGymProfileId).toBe('gp_1')
    expect(backup.data.gymProfiles).toHaveLength(1)
    expect(backup.data.gymProfiles[0]).toMatchObject({
      id: 'gp_1',
      name: 'Home',
      loadingIncrementKg: 1,
      availableWeightsKg: [20, 30.123],
      dumbbellWeightsKg: [10, 12.5],
      kettlebellWeightsKg: [16, 24],
      cableWeightsKg: [2.5, 5],
      machineWeightsKg: [30, 40],
      bandResistanceKg: [5, 10],
      barWeightKg: 15,
      availablePlatesKg: [25, 10],
    })
    expect(backup.data.gymEquipment.map((row) => row.equipment)).toEqual(['machine', 'dumbbell'])
  })

  it('round-trips v4 progress photos', () => {
    const backup = normalizeHypertrophyOSBackup(v4ProgramFixture())
    expect(backup.version).toBe(9)
    expect(backup.data.progressPhotos).toEqual([
      {
        id: 'pp_1',
        takenAt: 2100,
        pose: 'front',
        imageDataUrl: TINY_PNG_DATA_URL,
        note: 'start',
        createdAt: 2200,
      },
    ])
  })

  it('round-trips v4 programs and validates program-owned templates', () => {
    const backup = normalizeHypertrophyOSBackup(v4ProgramFixture())
    expect(backup.data.programs).toEqual([
      {
        id: 'prog_1',
        name: 'Strength Block',
        notes: 'base',
        status: 'active',
        source: 'manual',
        revision: 0,
        cycleCount: 8,
        currentCycleIndex: 2,
        currentTemplateIndex: 0,
        workoutsPerWeek: 3,
        scheduleDays: [1, 3, 5],
        sessionDurationMin: 60,
        trainingSplit: 'upper_lower',
        goal: 'strength',
        focusMuscleTargets: [],
        deprioritizedMuscleGroupIds: [],
        focusExerciseIds: [],
        gymProfileId: 'gp_1',
        deloadMode: 'last_cycle',
        createdAt: 3000,
        updatedAt: 4000,
      },
    ])
    expect(backup.data.workoutTemplates[0].programId).toBe('prog_1')
    expect(backup.data.workoutTemplates[0].programOrderIndex).toBe(0)
    expect(backup.data.workouts[0].source).toBe('program')
    expect(backup.data.workouts[0].programTemplateId).toBe('wt_1')
    expect(backup.data.programCycleOverrides).toMatchObject([
      {
        id: 'pco_1',
        programId: 'prog_1',
        cycleIndex: 2,
        templateExerciseId: 'te_1',
        exerciseId: null,
        targetSets: 4,
        targetWeightKg: 65,
        restSeconds: 120,
      },
    ])
  })

  it('defaults omitted focus and machine-station metadata collections on every backup graph owner', () => {
    const fixture = v6CustomFixture()
    delete (fixture.data.planConfig as Record<string, unknown>).focusExerciseIds
    delete (fixture.data.planConfig as Record<string, unknown>).machineStationProfiles
    delete (fixture.data.programs as Record<string, unknown>[])[0].focusExerciseIds
    delete (fixture.data.gymProfiles as Record<string, unknown>[])[0].machineStationProfiles

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.data.planConfig.focusExerciseIds).toEqual([])
    expect(backup.data.planConfig.machineStationProfiles).toEqual([])
    expect(backup.data.programs[0]?.focusExerciseIds).toEqual([])
    expect(backup.data.gymProfiles[0]?.machineStationProfiles).toEqual([])
  })

  it('round-trips v5 exercise feedback and rejects duplicate exercise rows', () => {
    const backup = normalizeHypertrophyOSBackup(v5FeedbackFixture())
    expect(backup.version).toBe(9)
    expect(backup.data.exerciseFeedback).toEqual([
      {
        id: `feedback:${EXERCISES[0].id}`,
        exerciseId: EXERCISES[0].id,
        rating: 4,
        recommendation: 'more',
        restSeconds: null,
        createdAt: 5000,
        updatedAt: 6000,
      },
    ])

    const duplicate = v5FeedbackFixture()
    const duplicateFeedback = duplicate.data.exerciseFeedback as Record<string, unknown>[]
    duplicateFeedback.push({
      ...duplicateFeedback[0],
      id: 'feedback:duplicate',
    })
    expect(() => normalizeHypertrophyOSBackup(duplicate)).toThrow(/duplicate exercise feedback/i)
  })

  it('round-trips v6 custom exercises with canonical metadata', () => {
    const backup = normalizeHypertrophyOSBackup(v6CustomFixture())
    expect(backup.version).toBe(9)
    expect(backup.data.customExercises).toEqual([
      {
        id: 'custom_landmine_press',
        name: 'Landmine Press',
        force: 'push',
        level: 'intermediate',
        mechanic: 'compound',
        equipment: 'landmine',
        category: 'strength',
        instructions: ['Brace your trunk.', 'Press upward.'],
        images: [],
        muscles: [
          { muscleGroupId: 2, role: 'primary', weight: 1 },
          { muscleGroupId: 1, role: 'secondary', weight: 0.5 },
        ],
        isCustom: true,
        source: 'user',
      },
    ])
  })

  it('accepts null custom mechanic and laterality defaults on the backup path', () => {
    const fixture = v6CustomFixture()
    const custom = (fixture.data.customExercises as Record<string, unknown>[])[0]!
    custom.mechanic = null
    custom.laterality = null

    const backup = normalizeHypertrophyOSBackup(fixture)
    const normalized = backup.data.customExercises[0]

    expect(normalized?.mechanic).toBeNull()
    expect(normalized).not.toHaveProperty('laterality')
  })

  it.each([
    ['isCustom false', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.isCustom = false
    }, /user custom exercise/i],
    ['source other than user', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.source = 'wger'
    }, /user custom exercise/i],
    ['non-empty images', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.images = ['custom.jpg']
    }, /images.*empty/i],
    ['missing muscles', (fixture: ReturnType<typeof v6CustomFixture>) => {
      delete (fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles
    }, /muscles.*primary/i],
    ['empty muscles', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles = []
    }, /muscles.*primary/i],
    ['unexpected primary muscle weight', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles = [
        { muscleGroupId: 2, role: 'primary', weight: 0.5 },
      ]
    }, /weight.*role/i],
    ['two primary muscles', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles = [
        { muscleGroupId: 2, role: 'primary', weight: 1 },
        { muscleGroupId: 3, role: 'primary', weight: 1 },
      ]
    }, /one primary muscle/i],
    ['zero primary muscles', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.muscles = [
        { muscleGroupId: 2, role: 'secondary', weight: 0.5 },
      ]
    }, /one primary muscle/i],
    ['id without the custom prefix', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.id = 'backup_press'
    }, /custom_.*prefix/i],
    ['blank name', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.customExercises as Record<string, unknown>[])[0]!.name = '   '
    }, /name.*non-empty/i],
    ['duplicate custom names', (fixture: ReturnType<typeof v6CustomFixture>) => {
      const custom = (fixture.data.customExercises as Record<string, unknown>[])[0]!
      ;(fixture.data.customExercises as Record<string, unknown>[]).push({
        ...custom,
        id: 'custom_second_backup_press',
        aliases: [],
      })
    }, /duplicate.*custom exercise name/i],
    ['alias matching another custom name', (fixture: ReturnType<typeof v6CustomFixture>) => {
      const first = (fixture.data.customExercises as Record<string, unknown>[])[0]!
      first.name = 'First Backup Press'
      ;(fixture.data.customExercises as Record<string, unknown>[]).push({
        ...first,
        id: 'custom_second_backup_press',
        name: 'Second Backup Press',
        aliases: ['First Backup Press'],
      })
    }, /conflicts with a custom exercise name/i],
    ['customExercises not an array', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data as Record<string, unknown>).customExercises = { invalid: true }
    }, /customExercises must be an array/i],
  ] as const)('rejects %s without writing backup source data', async (_name, mutate, error) => {
    const fixture = v6CustomFixture()
    mutate(fixture)
    const before = await backupSourceSnapshot()

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(error)

    expect(await backupSourceSnapshot()).toEqual(before)
  })

  it('restores custom aliases without changing the backup version and rejects collisions', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].aliases = [
      '  Landmine Press Alt  ',
      'Press From a Landmine',
    ]

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].aliases).toEqual([
      'Landmine Press Alt',
      'Press From a Landmine',
    ])

    const blankAlias = v6CustomFixture()
    ;(blankAlias.data.customExercises as Record<string, unknown>[])[0].aliases = [
      '   ',
      '  Kept Backup Alias  ',
    ]
    expect(normalizeHypertrophyOSBackup(blankAlias).data.customExercises[0].aliases)
      .toEqual(['Kept Backup Alias'])

    const bundledAlias = v6CustomFixture()
    ;(bundledAlias.data.customExercises as Record<string, unknown>[])[0].aliases = ['Pushups']
    expect(() => normalizeHypertrophyOSBackup(bundledAlias)).toThrow(/matches bundled exercise/i)

    const bundledCanonical = v6CustomFixture()
    ;(bundledCanonical.data.customExercises as Record<string, unknown>[])[0].name = 'Pushups'
    expect(() => normalizeHypertrophyOSBackup(bundledCanonical)).toThrow(/duplicates bundled exercise/i)

    const duplicateAlias = v6CustomFixture()
    ;(duplicateAlias.data.customExercises as Record<string, unknown>[])[0].aliases = ['Landmine Press Alt']
    ;(duplicateAlias.data.customExercises as Record<string, unknown>[]).push({
      ...(duplicateAlias.data.customExercises as Record<string, unknown>[])[0],
      id: 'custom_second_press',
      name: 'Second Press',
      aliases: ['Landmine Press Alt'],
    })
    expect(() => normalizeHypertrophyOSBackup(duplicateAlias)).toThrow(/duplicate custom exercise alias/i)
  })

  it('preserves an optional custom exercise note without changing the backup version', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].note = '  Keep the handle close.  '

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].note).toBe('Keep the handle close.')

    const blank = v6CustomFixture()
    ;(blank.data.customExercises as Record<string, unknown>[])[0].note = '   '
    expect(normalizeHypertrophyOSBackup(blank).data.customExercises[0]).not.toHaveProperty('note')
  })

  it('preserves a custom bodyweight override without changing the backup version', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].bodyweightLoadFraction = 0.8

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].bodyweightLoadFraction).toBe(0.8)

    const invalid = v6CustomFixture()
    ;(invalid.data.customExercises as Record<string, unknown>[])[0].bodyweightLoadFraction = 1.26
    expect(() => normalizeHypertrophyOSBackup(invalid)).toThrow(/between 0 and 1\.25/i)
  })

  it('preserves the additive custom strength tracking metric and defaults legacy rows to reps', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].trackingMetric = 'weight'

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].trackingMetric).toBe('weight')
    expect(normalizeHypertrophyOSBackup(v6CustomFixture()).data.customExercises[0])
      .not.toHaveProperty('trackingMetric')

    const invalid = v6CustomFixture()
    ;(invalid.data.customExercises as Record<string, unknown>[])[0].trackingMetric = 'duration'
    expect(() => normalizeHypertrophyOSBackup(invalid)).toThrow(/trackingMetric/i)
  })

  it('preserves additive custom laterality and logged side without changing backup version', () => {
    const fixture = v6CustomFixture()
    ;(fixture.data.customExercises as Record<string, unknown>[])[0].laterality = 'unilateral'
    ;(fixture.data.workoutExercises as Record<string, unknown>[])[0].exerciseId = 'custom_landmine_press'
    ;(fixture.data.exerciseSets as Record<string, unknown>[])[0].side = 'left'

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].laterality).toBe('unilateral')
    expect(backup.data.exerciseSets[0].side).toBe('left')
    expect(normalizeHypertrophyOSBackup(v6CustomFixture()).data.exerciseSets[0])
      .not.toHaveProperty('side')

    const invalidLaterality = v6CustomFixture()
    ;(invalidLaterality.data.customExercises as Record<string, unknown>[])[0].laterality = 'alternating'
    expect(() => normalizeHypertrophyOSBackup(invalidLaterality)).toThrow(/laterality/i)

    const invalidSide = v6CustomFixture()
    ;(invalidSide.data.exerciseSets as Record<string, unknown>[])[0].side = 'middle'
    expect(() => normalizeHypertrophyOSBackup(invalidSide)).toThrow(/side/i)
  })

  it('restores custom cardio categories without changing the backup version', () => {
    const activity = v6CustomFixture()
    ;(activity.data.customExercises as Record<string, unknown>[])[0].category = 'cardio'

    const backup = normalizeHypertrophyOSBackup(activity)

    expect(backup.version).toBe(9)
    expect(backup.data.customExercises[0].category).toBe('cardio')
  })

  it('defaults explainability arrays for older backups and preserves v7 reasons', () => {
    const older = normalizeHypertrophyOSBackup(v6CustomFixture())
    expect(older.data.workouts[0].generationReasons).toEqual([])
    expect(older.data.workoutExercises[0].selectionReasons).toEqual([])

    const current = normalizeHypertrophyOSBackup(v7ExplainabilityFixture())
    expect(current.data.workouts[0].generationReasons).toEqual([
      'Built for Push Day using the split and current recovery.',
    ])
    expect(current.data.workoutExercises[0].selectionReasons).toEqual(['Primary mover for Chest.'])
  })

  it('rejects fractional custom muscle ids and missing custom exercise links', () => {
    const fractional = v6CustomFixture()
    ;(fractional.data.customExercises as Record<string, unknown>[])[0].muscles = [
      { muscleGroupId: 1.5, role: 'primary', weight: 1 },
    ]
    expect(() => normalizeHypertrophyOSBackup(fractional)).toThrow(/canonical id/i)

    const missingLink = v6CustomFixture()
    ;(missingLink.data.workoutExercises as Record<string, unknown>[])[0].exerciseId = 'custom_missing'
    expect(() => normalizeHypertrophyOSBackup(missingLink)).toThrow(/missing custom exercise/i)
  })

  it.each([
    ['plan focus intent', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).focusExerciseIds = ['custom_missing']
    }],
    ['plan machine station', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.planConfig as Record<string, unknown>).machineStationProfiles = [{
        id: 'station-missing',
        name: 'Missing station',
        exerciseIds: ['custom_missing'],
        availableWeightsKg: [],
        loadingIncrementKg: null,
      }]
    }],
    ['program focus intent', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.programs as Record<string, unknown>[])[0].focusExerciseIds = ['custom_missing']
    }],
    ['saved gym-profile machine station', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.gymProfiles as Record<string, unknown>[])[0].machineStationProfiles = [{
        id: 'station-missing',
        name: 'Missing station',
        exerciseIds: ['custom_missing'],
        availableWeightsKg: [],
        loadingIncrementKg: null,
      }]
    }],
  ])('rejects missing custom links from %s metadata', (_label, mutate) => {
    const fixture = v6CustomFixture()
    mutate(fixture)
    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing custom exercise/i)
  })

  it('round-trips v2 templates and sanitizes prescription fields like a workout exercise', () => {
    const backup = normalizeHypertrophyOSBackup(v2Fixture())
    expect(backup.data.workoutTemplates).toHaveLength(1)
    expect(backup.data.workoutTemplates[0].source).toBe('from_workout')
    expect(backup.data.workoutTemplates[0].sourceWorkoutId).toBe('w_backup')
    expect(backup.data.templateExercises).toHaveLength(1)
    expect(backup.data.templateExercises[0].targetWeightKg).toBeNull() // -5 sanitized
  })

  it('restores v1 files (no template arrays) with empty templates', () => {
    const backup = normalizeHypertrophyOSBackup(backupFixture()) // version 1, no template keys
    expect(backup.data.progressPhotos).toEqual([])
    expect(backup.data.gymProfiles).toEqual([])
    expect(backup.data.gymEquipment).toEqual([])
    expect(backup.data.programs).toEqual([])
    expect(backup.data.workoutTemplates).toEqual([])
    expect(backup.data.templateExercises).toEqual([])
    expect(backup.data.programCycleOverrides).toEqual([])
    expect(backup.data.exerciseFeedback).toEqual([])
    expect(backup.data.customExercises).toEqual([])
  })

  it('normalizes an older backup with omitted optional arrays without mutating source links', () => {
    const fixture = backupFixture() // version 1 intentionally omits newer optional table arrays
    const source = backupFixture()

    const backup = normalizeHypertrophyOSBackup(fixture)

    expect({
      progressPhotos: backup.data.progressPhotos,
      gymProfiles: backup.data.gymProfiles,
      gymEquipment: backup.data.gymEquipment,
      programs: backup.data.programs,
      workoutTemplates: backup.data.workoutTemplates,
      templateExercises: backup.data.templateExercises,
      programCycleOverrides: backup.data.programCycleOverrides,
      exerciseFeedback: backup.data.exerciseFeedback,
      customExercises: backup.data.customExercises,
    }).toEqual({
      progressPhotos: [],
      gymProfiles: [],
      gymEquipment: [],
      programs: [],
      workoutTemplates: [],
      templateExercises: [],
      programCycleOverrides: [],
      exerciseFeedback: [],
      customExercises: [],
    })
    expect(backup.data.workoutExercises).toEqual([
      expect.objectContaining({ id: 'we_backup', workoutId: 'w_backup' }),
    ])
    expect(backup.data.exerciseSets).toEqual([
      expect.objectContaining({ id: 's_backup', workoutExerciseId: 'we_backup' }),
    ])
    expect(fixture).toEqual(source)
  })

  const introducedBackupTableCases: Array<{
    version: number
    table: string
    fixture: () => unknown
  }> = [
    { version: 2, table: 'workoutTemplates', fixture: v2Fixture },
    { version: 2, table: 'templateExercises', fixture: v2Fixture },
    { version: 3, table: 'gymProfiles', fixture: v3Fixture },
    { version: 3, table: 'gymEquipment', fixture: v3Fixture },
    { version: 4, table: 'progressPhotos', fixture: v4ProgramFixture },
    { version: 4, table: 'programs', fixture: v4ProgramFixture },
    { version: 4, table: 'programCycleOverrides', fixture: v4ProgramFixture },
    { version: 5, table: 'exerciseFeedback', fixture: v5FeedbackFixture },
    { version: 6, table: 'customExercises', fixture: v6CustomFixture },
    { version: 9, table: 'exerciseSetSegments', fixture: v9SetSegmentsFixture },
  ]

  it.each(introducedBackupTableCases)(
    'rejects a missing $table table from a v$version backup',
    ({ table, fixture }) => {
      const value = fixture() as { data: Record<string, unknown> }
      delete value.data[table]

      expect(() => normalizeHypertrophyOSBackup(value)).toThrow(
        `backup.data.${table} must be an array.`,
      )
    },
  )

  it('rejects a missing current-version table before replacing persisted rows', async () => {
    await atomicDb.workouts.put(atomicWorkoutRecord({ id: 'w-preserve-on-invalid-backup' }))
    const before = await backupSourceSnapshot()
    const invalid = v9SetSegmentsFixture() as { data: Record<string, unknown> }
    delete invalid.data.customExercises

    await expect(restoreHypertrophyOSBackup(JSON.stringify(invalid))).rejects.toThrow(
      /backup\.data\.customExercises must be an array/i,
    )
    expect(await backupSourceSnapshot()).toEqual(before)
  })

  const DOCUMENTED_BACKUP_VERSION = 9
  const SHIPPED_BACKUP_VERSIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const

  type NormalizedBackup = ReturnType<typeof normalizeHypertrophyOSBackup>
  const backupVersionCases: Array<{
    version: number
    history: string
    fixture: () => unknown
    verifyIntroducedData: (backup: NormalizedBackup) => void
  }> = [
    {
      version: 1,
      history: 'core logs and body metrics',
      fixture: backupFixture,
      verifyIntroducedData: (backup) => {
        expect({
          progressPhotos: backup.data.progressPhotos,
          gymProfiles: backup.data.gymProfiles,
          gymEquipment: backup.data.gymEquipment,
          programs: backup.data.programs,
          workoutTemplates: backup.data.workoutTemplates,
          templateExercises: backup.data.templateExercises,
          programCycleOverrides: backup.data.programCycleOverrides,
          exerciseFeedback: backup.data.exerciseFeedback,
          customExercises: backup.data.customExercises,
        }).toEqual({
          progressPhotos: [],
          gymProfiles: [],
          gymEquipment: [],
          programs: [],
          workoutTemplates: [],
          templateExercises: [],
          programCycleOverrides: [],
          exerciseFeedback: [],
          customExercises: [],
        })
      },
    },
    {
      version: 2,
      history: 'saved workout templates',
      fixture: v2Fixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.workoutTemplates).toEqual([
          expect.objectContaining({ id: 'wt_1', sourceWorkoutId: 'w_backup' }),
        ])
        expect(backup.data.templateExercises).toEqual([
          expect.objectContaining({ id: 'te_1', templateId: 'wt_1', targetWeightKg: null }),
        ])
      },
    },
    {
      version: 3,
      history: 'gym profiles and equipment',
      fixture: v3Fixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.planConfig.activeGymProfileId).toBe('gp_1')
        expect(backup.data.gymProfiles).toEqual([
          expect.objectContaining({ id: 'gp_1', name: 'Home', availableWeightsKg: [20, 30.123] }),
        ])
        expect(backup.data.gymEquipment.map((row) => row.id)).toEqual(['ge_1', 'ge_2'])
      },
    },
    {
      version: 4,
      history: 'progress photos, programs, and cycle overrides',
      fixture: v4ProgramFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.progressPhotos).toEqual([
          expect.objectContaining({ id: 'pp_1', imageDataUrl: TINY_PNG_DATA_URL }),
        ])
        expect(backup.data.programs).toEqual([
          expect.objectContaining({ id: 'prog_1', goal: 'strength', gymProfileId: 'gp_1' }),
        ])
        expect(backup.data.workoutTemplates[0]).toMatchObject({ id: 'wt_1', programId: 'prog_1' })
        expect(backup.data.workouts[0]).toMatchObject({
          id: 'w_backup',
          programId: 'prog_1',
          programTemplateId: 'wt_1',
        })
        expect(backup.data.programCycleOverrides).toEqual([
          expect.objectContaining({ id: 'pco_1', exerciseId: null }),
        ])
      },
    },
    {
      version: 5,
      history: 'exercise feedback',
      fixture: v5FeedbackFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.exerciseFeedback).toEqual([
          expect.objectContaining({
            id: `feedback:${EXERCISES[0].id}`,
            exerciseId: EXERCISES[0].id,
            restSeconds: null,
          }),
        ])
      },
    },
    {
      version: 6,
      history: 'custom exercises',
      fixture: v6CustomFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.customExercises).toEqual([
          expect.objectContaining({ id: 'custom_landmine_press', name: 'Landmine Press' }),
        ])
      },
    },
    {
      version: 7,
      history: 'generator explanations',
      fixture: v7ExplainabilityFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.workouts[0].generationReasons).toEqual([
          'Built for Push Day using the split and current recovery.',
        ])
        expect(backup.data.workoutExercises[0].selectionReasons).toEqual([
          'Primary mover for Chest.',
        ])
      },
    },
    {
      version: 8,
      history: 'cycle-only exercise replacements',
      fixture: v8CycleReplacementFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.programCycleOverrides).toEqual([
          expect.objectContaining({ id: 'pco_1', exerciseId: EXERCISES[1].id }),
        ])
      },
    },
    {
      version: 9,
      history: 'normalized drop/myo child bouts',
      fixture: v9SetSegmentsFixture,
      verifyIntroducedData: (backup) => {
        expect(backup.data.exerciseSets[0]).toMatchObject({ id: 's_backup', setType: 'drop' })
        expect(backup.data.exerciseSetSegments).toEqual([
          expect.objectContaining({
            id: 'segment_backup',
            exerciseSetId: 's_backup',
            segmentIndex: 0,
            reps: 6,
            partialReps: 2,
            hitFailure: true,
          }),
        ])
      },
    },
  ]

  /*
   * This matrix deliberately copies the documented format history instead of importing private
   * implementation constants. A new export version or a changed accepted range must therefore be
   * accompanied by an explicit fixture and assertion for the data that version introduced.
   */
  describe('backup version compatibility matrix', () => {
    it('enumerates every documented shipped version exactly once', () => {
      expect(backupVersionCases.map(({ version }) => version)).toEqual(SHIPPED_BACKUP_VERSIONS)
    })

    it.each(backupVersionCases)(
      'restores v$version ($history) through the database without losing introduced records',
      async ({ version, fixture, verifyIntroducedData }) => {
        const result = await restoreHypertrophyOSBackup(JSON.stringify(fixture()))
        expect(result).toMatchObject({
          workoutsRestored: 1,
          workoutExercisesRestored: 1,
          setsRestored: 1,
          setSegmentsRestored: version === 9 ? 1 : 0,
          bodyMetricsRestored: 1,
        })

        const current = parseHypertrophyOSBackupJson(await exportHypertrophyOSBackup())
        expect(current.version).toBe(DOCUMENTED_BACKUP_VERSION)
        expect(current.data.workouts).toEqual([expect.objectContaining({ id: 'w_backup' })])
        expect(current.data.workoutExercises).toEqual([
          expect.objectContaining({ id: 'we_backup', workoutId: 'w_backup' }),
        ])
        expect(current.data.exerciseSets).toEqual([
          expect.objectContaining({ id: 's_backup', workoutExerciseId: 'we_backup' }),
        ])
        expect(current.data.settings.id).toBe('singleton')
        expect(current.data.planConfig.id).toBe('singleton')
        verifyIntroducedData(current)
      },
    )

    it('refuses every unsupported version shape with an actionable message', () => {
      const rejected: unknown[] = [
        DOCUMENTED_BACKUP_VERSION + 1,
        0,
        -1,
        1.5,
        String(DOCUMENTED_BACKUP_VERSION), // a number-like string is still not a number
        null,
        undefined,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        [DOCUMENTED_BACKUP_VERSION],
      ]

      for (const version of rejected) {
        const fixture = backupFixture() as Record<string, unknown>
        fixture.version = version
        expect(
          () => normalizeHypertrophyOSBackup(fixture),
          `version ${String(version)} must be refused`,
        ).toThrow(/unsupported.*version/i)
      }
    })

    it('names the offending version in the error so the user can act on it', () => {
      const fixture = backupFixture() as Record<string, unknown>
      fixture.version = 999
      expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/999/)
    })

    it('exports the current stable shape and restores that exported file end to end', async () => {
      await restoreHypertrophyOSBackup(JSON.stringify(v8CycleReplacementFixture()))
      const exported = await exportHypertrophyOSBackup()
      const raw = JSON.parse(exported) as {
        app: string
        version: number
        exportedAt: number
        data: Record<string, unknown>
      }

      expect(Object.keys(raw)).toEqual(['app', 'version', 'exportedAt', 'data'])
      expect(raw.app).toBe('HypertrophyOS')
      expect(raw.version).toBe(DOCUMENTED_BACKUP_VERSION)
      expect(typeof raw.exportedAt).toBe('number')
      expect(Object.keys(raw.data)).toEqual([
        'settings',
        'planConfig',
        'workouts',
        'workoutExercises',
        'exerciseSets',
        'exerciseSetSegments',
        'bodyMetrics',
        'progressPhotos', 'gymProfiles', 'gymEquipment', 'programs', 'workoutTemplates',
        'templateExercises', 'programCycleOverrides', 'exerciseFeedback', 'customExercises',
      ])
      expect(raw.data.programCycleOverrides).toEqual([
        expect.objectContaining({ id: 'pco_1', exerciseId: EXERCISES[1].id }),
      ])

      const result = await restoreHypertrophyOSBackup(exported)
      expect(result.programCycleOverridesRestored).toBe(1)
      expect((await atomicDb.programCycleOverrides.get('pco_1'))?.exerciseId).toBe(EXERCISES[1].id)
    })
  })

  it('rejects duplicate source-record ids before restore can overwrite rows', () => {
    const duplicateWorkout = v4ProgramFixture()
    const workouts = duplicateWorkout.data.workouts as Record<string, unknown>[]
    workouts.push({ ...workouts[0] })
    expect(() => normalizeHypertrophyOSBackup(duplicateWorkout)).toThrow(/duplicate workout/i)

    const duplicateTemplate = v4ProgramFixture()
    const templates = duplicateTemplate.data.workoutTemplates as Record<string, unknown>[]
    templates.push({ ...templates[0] })
    expect(() => normalizeHypertrophyOSBackup(duplicateTemplate)).toThrow(/duplicate workout template/i)
  })

  it.each([
    {
      failure: 'duplicate source ids',
      fixture: () => {
        const duplicate = v4ProgramFixture()
        const workouts = duplicate.data.workouts as Record<string, unknown>[]
        workouts.push({ ...workouts[0] })
        return duplicate
      },
      error: /duplicate workout/i,
    },
    {
      failure: 'program/template ownership mismatches',
      fixture: () => {
        const mismatched = v4ProgramFixture()
        ;(mismatched.data.workoutTemplates as Record<string, unknown>[])[0].programId = null
        return mismatched
      },
      error: /outside its program template/i,
    },
  ])('rejects $failure before a transaction and preserves every local source table', async ({ fixture, error }) => {
    const oldWorkout = atomicWorkoutRecord({ id: 'w-before-invalid-restore' })
    const oldSlot = we({
      id: 'we-before-invalid-restore',
      workoutId: oldWorkout.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    await atomicDb.settings.put({ ...DEFAULT_SETTINGS, bodyweightKg: 77 })
    await atomicDb.planConfig.put(DEFAULT_PLAN)
    await atomicDb.workouts.put(oldWorkout)
    await atomicDb.workoutExercises.put(oldSlot)
    await atomicDb.exerciseSets.put(atomicSet(oldSlot.id))
    await atomicDb.bodyMetrics.put({ id: 'bm-before-invalid-restore', loggedAt: 1, bodyweightKg: 77 })
    const before = await backupSourceSnapshot()

    await expect(restoreHypertrophyOSBackup(JSON.stringify(fixture()))).rejects.toThrow(error)

    expect(await backupSourceSnapshot()).toEqual(before)
    expect(atomicTransactionTables()).toEqual([])
  })

  it('rejects broken gym profile links', () => {
    const orphan = v3Fixture()
    ;(orphan.data.gymEquipment as { gymProfileId: string }[])[0].gymProfileId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(orphan)).toThrow(/missing gym profile/i)

    const missingActive = v3Fixture()
    ;(missingActive.data.planConfig as Record<string, unknown>).activeGymProfileId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingActive)).toThrow(/missing gym profile/i)
  })

  it('rejects broken program links', () => {
    const missingTemplateProgram = v4ProgramFixture()
    ;(missingTemplateProgram.data.workoutTemplates as Record<string, unknown>[])[0].programId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingTemplateProgram)).toThrow(/missing program/i)

    const missingWorkoutProgram = v4ProgramFixture()
    ;(missingWorkoutProgram.data.workouts as Record<string, unknown>[])[0].programId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingWorkoutProgram)).toThrow(/missing program/i)

    const missingWorkoutTemplate = v4ProgramFixture()
    ;(missingWorkoutTemplate.data.workouts as Record<string, unknown>[])[0].programTemplateId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingWorkoutTemplate)).toThrow(/missing program template/i)

    const mismatchedWorkoutTemplate = v4ProgramFixture()
    ;(mismatchedWorkoutTemplate.data.workoutTemplates as Record<string, unknown>[])[0].programId = null
    expect(() => normalizeHypertrophyOSBackup(mismatchedWorkoutTemplate)).toThrow(/outside its program template/i)

    const crossProgramTemplate = v4ProgramFixture()
    ;(crossProgramTemplate.data.programs as Record<string, unknown>[]).push({
      ...(crossProgramTemplate.data.programs as Record<string, unknown>[])[0],
      id: 'prog_2',
      name: 'Second Block',
      status: 'library',
    })
    ;(crossProgramTemplate.data.workoutTemplates as Record<string, unknown>[])[0].programId = 'prog_2'
    expect(() => normalizeHypertrophyOSBackup(crossProgramTemplate)).toThrow(/outside its program template/i)

    const crossProgramOverride = v4ProgramFixture()
    ;(crossProgramOverride.data.programs as Record<string, unknown>[]).push({
      ...(crossProgramOverride.data.programs as Record<string, unknown>[])[0],
      id: 'prog_2',
      name: 'Second Block',
      status: 'library',
    })
    ;(crossProgramOverride.data.workoutTemplates as Record<string, unknown>[])[0].programId = 'prog_2'
    const workout = (crossProgramOverride.data.workouts as Record<string, unknown>[])[0]!
    workout.source = 'manual'
    workout.programId = null
    workout.programTemplateId = null
    workout.programCycleIndex = null
    expect(() => normalizeHypertrophyOSBackup(crossProgramOverride)).toThrow(/outside its program/i)

    const duplicateActive = v4ProgramFixture()
    ;(duplicateActive.data.programs as Record<string, unknown>[]).push({
      ...(duplicateActive.data.programs as Record<string, unknown>[])[0],
      id: 'prog_2',
    })
    expect(() => normalizeHypertrophyOSBackup(duplicateActive)).toThrow(/more than one active program/i)

    const missingOverrideSlot = v4ProgramFixture()
    ;(missingOverrideSlot.data.programCycleOverrides as Record<string, unknown>[])[0].templateExerciseId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(missingOverrideSlot)).toThrow(/missing template exercise/i)

    const nonProgramWithLinks = v4ProgramFixture()
    ;(nonProgramWithLinks.data.workouts as Record<string, unknown>[])[0].source = 'generated'
    expect(() => normalizeHypertrophyOSBackup(nonProgramWithLinks)).toThrow(/non-program.*provenance/i)

    const programWithoutDayLink = v4ProgramFixture()
    ;(programWithoutDayLink.data.workouts as Record<string, unknown>[])[0].programTemplateId = null
    expect(() => normalizeHypertrophyOSBackup(programWithoutDayLink)).toThrow(/missing program provenance/i)
  })

  it('rejects a workout exercise whose parent workout is missing', () => {
    const fixture = backupFixture()
    fixture.data.workoutExercises[0].workoutId = 'missing'

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing workout/i)
  })

  it('rejects a program that points to a missing gym profile', () => {
    const fixture = v4ProgramFixture()
    ;(fixture.data.programs as Record<string, unknown>[])[0].gymProfileId = 'missing'

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing gym profile/i)
  })

  it('rejects exercises under a program rest day', () => {
    const fixture = v4ProgramFixture()
    ;(fixture.data.workoutTemplates as Record<string, unknown>[])[0].isRestDay = true

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/rest day.*cannot contain exercises/i)
  })

  it.each([
    ['warm-up parent', (parent: Record<string, unknown>) => {
      parent.isWarmup = true
      parent.setType = 'warmup'
    }, /warm-up set/i],
    ['non-grouped parent', (parent: Record<string, unknown>) => {
      parent.setType = 'normal'
    }, /non-grouped set/i],
    ['timed parent', (parent: Record<string, unknown>) => {
      parent.durationS = 30
    }, /timed.*(?:drop|set)/i],
    ['non-contiguous segment indexes', (_parent: Record<string, unknown>, segments: Record<string, unknown>[]) => {
      segments[0].segmentIndex = 2
    }, /non-contiguous segment indexes/i],
    ['duplicate segment indexes', (_parent: Record<string, unknown>, segments: Record<string, unknown>[]) => {
      segments.push({ ...segments[0], id: 'segment_backup_duplicate' })
    }, /duplicate or non-contiguous segment indexes/i],
  ])('rejects a grouped-set backup with a %s', (_label, mutate, error) => {
    const fixture = v9SetSegmentsFixture()
    const parent = (fixture.data.exerciseSets as Record<string, unknown>[])[0]
    const segments = (fixture.data as Record<string, unknown>).exerciseSetSegments as Record<string, unknown>[]
    mutate(parent, segments)

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(error)
  })

  it.each([
    ['an invalid cycle', (override: Record<string, unknown>) => {
      override.cycleIndex = 8
    }, /invalid cycle/i],
    ['a missing program', (override: Record<string, unknown>) => {
      override.programId = 'missing'
    }, /missing program/i],
    ['a duplicate cycle/template key', (_override: Record<string, unknown>, overrides: Record<string, unknown>[]) => {
      overrides.push({ ...overrides[0], id: 'pco_duplicate' })
    }, /duplicate program cycle override/i],
  ])('rejects a backup program cycle override with %s', (_label, mutate, error) => {
    const fixture = v4ProgramFixture()
    const overrides = fixture.data.programCycleOverrides as Record<string, unknown>[]
    mutate(overrides[0], overrides)

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(error)
  })

  it.each([
    ['template exercise', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.templateExercises as Record<string, unknown>[])[0].exerciseId = 'custom_missing'
    }],
    ['exercise feedback', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.exerciseFeedback as Record<string, unknown>[])[0].exerciseId = 'custom_missing'
    }],
    ['cycle override', (fixture: ReturnType<typeof v6CustomFixture>) => {
      ;(fixture.data.programCycleOverrides as Record<string, unknown>[])[0].exerciseId = 'custom_missing'
    }],
  ])('rejects a missing custom link from a %s row', (_label, mutate) => {
    const fixture = v6CustomFixture()
    mutate(fixture)

    expect(() => normalizeHypertrophyOSBackup(fixture)).toThrow(/missing custom exercise/i)
  })

  it('rejects an orphan template exercise', () => {
    const f = v2Fixture()
    ;(f.data.templateExercises as { templateId: string }[])[0].templateId = 'missing'
    expect(() => normalizeHypertrophyOSBackup(f)).toThrow(/missing template/i)
  })

  it('restores every source table atomically when a later backup write fails', async () => {
    const oldWorkout = atomicWorkoutRecord({ id: 'w-old-restore' })
    const oldSlot = we({ id: 'we-old-restore', workoutId: oldWorkout.id, exerciseId: ATOMIC_EXERCISE_ID })
    const oldSet = { ...atomicSet(oldSlot.id), setType: 'drop' as const }
    const oldSegment = {
      id: 'segment-old-restore',
      exerciseSetId: oldSet.id,
      segmentIndex: 0,
      reps: 4,
      weightKg: 40,
    }
    const oldProgram = atomicProgramRecord({ id: 'prog-old-restore' })
    const oldTemplate = tpl({ id: 'wt-old-restore', programId: oldProgram.id, programRevision: 0 })
    const oldTemplateExercise = te({
      id: 'te-old-restore',
      templateId: oldTemplate.id,
      exerciseId: ATOMIC_EXERCISE_ID,
    })
    await atomicDb.settings.put({ ...DEFAULT_SETTINGS, bodyweightKg: 77 })
    await atomicDb.planConfig.put(DEFAULT_PLAN)
    await atomicDb.workouts.put(oldWorkout)
    await atomicDb.workoutExercises.put(oldSlot)
    await atomicDb.exerciseSets.put(oldSet)
    await atomicDb.exerciseSetSegments.put(oldSegment)
    await atomicDb.bodyMetrics.put({ id: 'bm-old-restore' })
    await atomicDb.progressPhotos.put({ id: 'pp-old-restore' })
    await atomicDb.gymProfiles.put({ id: 'gp-old-restore' })
    await atomicDb.gymEquipment.put({ id: 'ge-old-restore' })
    await atomicDb.programs.put(oldProgram)
    await atomicDb.workoutTemplates.put(oldTemplate)
    await atomicDb.templateExercises.put(oldTemplateExercise)
    await atomicDb.programCycleOverrides.put({ id: 'pco-old-restore' })
    await atomicDb.exerciseFeedback.put({ id: 'feedback-old-restore' })
    await atomicDb.customExercises.put({ id: 'custom-old-restore' })
    const before = await Promise.all([
      atomicDb.settings.toArray(),
      atomicDb.planConfig.toArray(),
      atomicDb.workouts.toArray(),
      atomicDb.workoutExercises.toArray(),
      atomicDb.exerciseSets.toArray(),
      atomicDb.exerciseSetSegments.toArray(),
      atomicDb.bodyMetrics.toArray(),
      atomicDb.progressPhotos.toArray(),
      atomicDb.gymProfiles.toArray(),
      atomicDb.gymEquipment.toArray(),
      atomicDb.programs.toArray(),
      atomicDb.workoutTemplates.toArray(),
      atomicDb.templateExercises.toArray(),
      atomicDb.programCycleOverrides.toArray(),
      atomicDb.exerciseFeedback.toArray(),
      atomicDb.customExercises.toArray(),
    ])

    const fixture = v4ProgramFixture()
    fixture.data.exerciseSets[0].reps = 8
    atomicDb.failNext('templateExercises', 'bulkPut')

    await expect(restoreHypertrophyOSBackup(JSON.stringify(fixture))).rejects.toThrow(
      /injected templateExercises\.bulkPut failure/i,
    )

    const after = await Promise.all([
      atomicDb.settings.toArray(),
      atomicDb.planConfig.toArray(),
      atomicDb.workouts.toArray(),
      atomicDb.workoutExercises.toArray(),
      atomicDb.exerciseSets.toArray(),
      atomicDb.exerciseSetSegments.toArray(),
      atomicDb.bodyMetrics.toArray(),
      atomicDb.progressPhotos.toArray(),
      atomicDb.gymProfiles.toArray(),
      atomicDb.gymEquipment.toArray(),
      atomicDb.programs.toArray(),
      atomicDb.workoutTemplates.toArray(),
      atomicDb.templateExercises.toArray(),
      atomicDb.programCycleOverrides.toArray(),
      atomicDb.exerciseFeedback.toArray(),
      atomicDb.customExercises.toArray(),
    ])
    expect(after).toEqual(before)
    expect(await atomicDb.workouts.get('w_backup')).toBeUndefined()
    expect(await atomicDb.workoutTemplates.get('wt_1')).toBeUndefined()
    expect(await atomicDb.programs.get('prog_1')).toBeUndefined()
    expect(atomicTransactionTables()).toEqual([
      'settings',
      'planConfig',
      'workouts',
      'workoutExercises',
      'exerciseSets',
      'exerciseSetSegments',
      'bodyMetrics',
      'progressPhotos',
      'gymProfiles',
      'gymEquipment',
      'programs',
      'workoutTemplates',
      'templateExercises',
      'programCycleOverrides',
      'exerciseFeedback',
      'customExercises',
    ])
  })
})

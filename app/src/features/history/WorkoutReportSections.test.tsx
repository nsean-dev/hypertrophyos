// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { EnhancedWorkoutReport } from '../../lib/workoutReport'
import WorkoutReportSections from './WorkoutReportSections'

const COMPLETED_AT = Date.UTC(2026, 7, 8, 16, 30)

const REPORT: EnhancedWorkoutReport = {
  workoutId: 'workout-report-fixture',
  workoutName: 'Upper Body A',
  completedAt: COMPLETED_AT,
  durationMin: 44.4,
  volumeKg: 100,
  calories: 321,
  units: 'lb',
  prs: [
    {
      exerciseId: 'bench-press',
      exerciseName: 'Barbell Bench Press',
      prType: 'est1RM',
      value: 90,
      setDetails: { reps: 8, weightKg: 80, multiplier: 1 },
    },
    {
      exerciseId: 'pull-up',
      exerciseName: 'Pull-up',
      prType: 'reps',
      value: 12,
      setDetails: { reps: 12, weightKg: null, multiplier: 1 },
    },
    {
      exerciseId: 'deadlift',
      exerciseName: 'Deadlift',
      prType: 'volume',
      value: 100,
      setDetails: { reps: 5, weightKg: 100, multiplier: 1 },
    },
  ],
  muscleTargetProgress: {
    weekStart: Date.UTC(2026, 7, 3),
    weekEnd: Date.UTC(2026, 7, 10),
    muscles: [
      {
        muscleGroupId: 1,
        muscleName: 'Chest',
        target: 12,
        completed: 3,
        progressPct: -25,
        status: 'behind',
      },
      {
        muscleGroupId: 2,
        muscleName: 'Back',
        target: 10,
        completed: 10,
        progressPct: 100,
        status: 'met',
      },
      {
        muscleGroupId: 3,
        muscleName: 'Quads',
        target: 8,
        completed: 12,
        progressPct: 125,
        status: 'exceeded',
      },
      {
        muscleGroupId: 4,
        muscleName: 'Shoulders',
        target: 8,
        completed: 0,
        progressPct: Number.NaN,
        status: 'behind',
      },
    ],
    overallPct: 125,
    goalsHit: 2,
    totalMuscles: 4,
  },
  recoveryImpact: {
    muscles: [
      {
        muscleGroupId: 1,
        muscleName: 'Chest',
        recoveredPct: 42,
        fatigue: 120,
        status: 'fatigued',
        lastTrainedAt: COMPLETED_AT,
      },
      {
        muscleGroupId: 5,
        muscleName: 'Calves',
        recoveredPct: 96,
        fatigue: 2,
        status: 'fresh',
        lastTrainedAt: null,
      },
    ],
    overallRecovery: 68,
    mostFatiguedMuscles: ['Chest', 'Triceps'],
    mostFreshMuscles: ['Calves'],
  },
  nextSessionHints: [
    {
      type: 'muscle_focus',
      priority: 'high',
      message: 'Chest is behind weekly target (25%)',
      suggestion: 'Prioritize Chest in the next session',
    },
    {
      type: 'technique',
      priority: 'low',
      message: 'Keep a controlled tempo',
    },
  ],
  exercises: [],
}

function renderReport(overrides: Partial<EnhancedWorkoutReport> = {}, hasTimedActivity = false) {
  return render(
    <WorkoutReportSections
      report={{ ...REPORT, ...overrides }}
      hasTimedActivity={hasTimedActivity}
    />,
  )
}

function metricCard(label: string): HTMLElement {
  const card = screen.getByText(label, { exact: true }).parentElement
  if (!(card instanceof HTMLElement)) throw new Error(`Missing ${label} metric card`)
  return card
}

function targetRow(muscleName: string): HTMLElement {
  const bar = screen.getByRole('progressbar', { name: `${muscleName} weekly target` })
  const row = bar.closest('li')
  if (!(row instanceof HTMLElement)) throw new Error(`Missing ${muscleName} target row`)
  return row
}

describe('WorkoutReportSections', () => {
  afterEach(() => cleanup())

  it('renders summary metrics in report units with positive duration and calories', () => {
    renderReport()

    expect(within(metricCard('Duration')).getByText('44 min')).toBeVisible()
    expect(within(metricCard('Volume')).getByText('220 lb')).toBeVisible()
    expect(within(metricCard('Calories')).getByText('321 kcal')).toBeVisible()
  })

  it('withholds a total calorie value and explains timed activity', () => {
    renderReport({ calories: 321 }, true)

    expect(metricCard('Calories')).toHaveTextContent('—')
    expect(screen.getByRole('note')).toHaveTextContent(
      'Calories are unavailable for workouts with timed or activity sets',
    )
  })

  it.each([
    ['missing', undefined],
    ['zero', 0],
    ['negative', -5],
  ])('uses a safe duration fallback when duration is %s', (_label, durationMin) => {
    renderReport({ durationMin })

    expect(within(metricCard('Duration')).getByText('—')).toBeVisible()
  })

  it('renders each supported PR label with display-converted weight values', () => {
    renderReport()

    const records = screen.getByRole('heading', { name: 'Personal records' }).closest('section')
    expect(records).not.toBeNull()
    expect(within(records as HTMLElement).getByText('est. 1RM 198.4 lb')).toBeVisible()
    expect(within(records as HTMLElement).getByText('12 reps')).toBeVisible()
    expect(within(records as HTMLElement).getByText('220 lb volume')).toBeVisible()
  })

  it('clamps target progress values and exposes stable accessible values for every state', () => {
    renderReport()

    const targets = screen.getByRole('heading', { name: 'Weekly muscle targets' }).closest('section')
    expect(targets).not.toBeNull()
    expect(within(targets as HTMLElement).getByText('100% · 2/4 met')).toBeVisible()

    expect(screen.getByRole('progressbar', { name: 'Chest weekly target' })).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByRole('progressbar', { name: 'Back weekly target' })).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByRole('progressbar', { name: 'Quads weekly target' })).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByRole('progressbar', { name: 'Shoulders weekly target' })).toHaveAttribute('aria-valuenow', '0')

    expect(within(targetRow('Chest')).getByText('0% · 3.0/12.0 sets')).toBeVisible()
    expect(within(targetRow('Back')).getByText('100% · 10.0/10.0 sets')).toBeVisible()
    expect(within(targetRow('Quads')).getByText('100% · 12.0/8.0 sets')).toBeVisible()
  })

  it('renders recovery impact rows and the most-fatigued and most-fresh summaries', () => {
    renderReport()

    const recovery = screen.getByRole('heading', { name: 'Recovery impact' }).closest('section')
    expect(recovery).not.toBeNull()
    expect(within(recovery as HTMLElement).getByText('68% overall')).toBeVisible()
    expect(within(recovery as HTMLElement).getByText('Needs recovery:')).toBeVisible()
    expect(within(recovery as HTMLElement).getByText('Chest, Triceps')).toBeVisible()
    expect(within(recovery as HTMLElement).getByText('Most ready:')).toBeVisible()
    expect(within(recovery as HTMLElement).getByText('Calves')).toBeVisible()
  })

  it('renders non-empty next-session hints and only renders optional suggestions when supplied', () => {
    renderReport()

    const nextSession = screen.getByRole('heading', { name: 'Next workout' }).closest('section')
    expect(nextSession).not.toBeNull()
    expect(within(nextSession as HTMLElement).getByText('Chest is behind weekly target (25%)')).toBeVisible()
    expect(within(nextSession as HTMLElement).getByText('Prioritize Chest in the next session')).toBeVisible()
    expect(within(nextSession as HTMLElement).getByText('Keep a controlled tempo')).toBeVisible()
  })

  it('renders safe empty-state fallbacks for recovery and next-session hints', () => {
    renderReport({
      recoveryImpact: {
        ...REPORT.recoveryImpact,
        mostFatiguedMuscles: [],
        mostFreshMuscles: [],
      },
      nextSessionHints: [],
    })

    expect(screen.getByText('No dominant recovery impact')).toBeVisible()
    expect(screen.getByText('This workout did not produce a single standout recovery change.')).toBeVisible()
    expect(screen.getByText('Keep following your current plan for the next workout.')).toBeVisible()
  })

  /*
   * This is what a lifter reads straight after a session, so a number here is believed rather than
   * checked. The distinction these pin is between "we measured zero" and "we have nothing to show":
   * an unrecorded duration rendered as "0 min" is a claim the app cannot support, and it lands on
   * the one screen where the lifter is deciding whether the session counted.
   */

  it('shows a dash rather than zero when duration and calories were never measured', () => {
    renderReport({ durationMin: undefined, calories: 0 })

    expect(metricCard('Duration')).toHaveTextContent('—')
    expect(metricCard('Duration')).not.toHaveTextContent('0 min')
    expect(metricCard('Calories')).toHaveTextContent('—')
    expect(metricCard('Calories')).not.toHaveTextContent('0 kcal')
  })

  it('shows a dash for a duration that came back as zero or negative', () => {
    // A clock that ran backwards is missing data, not a zero-minute workout.
    renderReport({ durationMin: 0 })
    expect(metricCard('Duration')).toHaveTextContent('—')
    cleanup()

    renderReport({ durationMin: -5 })
    expect(metricCard('Duration')).toHaveTextContent('—')
  })

  it('says there were no new records instead of leaving the section blank', () => {
    renderReport({ prs: [] })

    expect(screen.getByText('No new personal records')).toBeVisible()
    // The count and the body must agree - "0 new" over a list of records would be a contradiction
    // the reader has to resolve.
    expect(screen.getByText('0 new')).toBeVisible()
  })

  it('says weekly target data is missing rather than showing empty progress bars', () => {
    renderReport({
      muscleTargetProgress: { ...REPORT.muscleTargetProgress, muscles: [], goalsHit: 0, totalMuscles: 0 },
    })

    expect(screen.getByText('No weekly target data yet')).toBeVisible()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })
})

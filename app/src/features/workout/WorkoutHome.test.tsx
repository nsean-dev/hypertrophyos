// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { Workout } from '../../types'
import WorkoutHome from './WorkoutHome'

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  reportError: vi.fn(),
  resumeWorkout: vi.fn(),
}))

const pausedWorkouts: Workout[] = [
  {
    id: 'paused-new',
    name: 'Newest paused',
    status: 'planned',
    source: 'manual',
    startedAt: 2000,
    completedAt: null,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: [],
  },
  {
    id: 'paused-old',
    name: 'Older paused',
    status: 'planned',
    source: 'template',
    startedAt: 1000,
    completedAt: null,
    programId: null,
    programTemplateId: null,
    programCycleIndex: null,
    generationReasons: [],
  },
]

vi.mock('react-router', () => ({
  NavLink: ({ children, ...props }: { children: ReactNode; [key: string]: unknown }) => (
    <a {...props}>{children}</a>
  ),
  useNavigate: () => mocks.navigate,
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: { workouts: { where: vi.fn() } },
}))

vi.mock('../../db/content', () => ({
  getExercise: vi.fn(),
}))

vi.mock('../../db/operations', () => ({
  createWorkout: vi.fn(),
  createWorkoutFromOnDemand: vi.fn(),
  createWorkoutFromProgramNextDay: vi.fn(),
  createWorkoutFromTemplateWithOptions: vi.fn(),
  deleteTemplate: vi.fn(),
  duplicateTemplate: vi.fn(),
  exportWorkoutTemplateJson: vi.fn(),
  generateAndCreateWorkout: vi.fn(),
  getTemplateExercises: vi.fn(),
  importWorkoutTemplateJson: vi.fn(),
  listProgramDaySummaries: vi.fn(),
  listProgramSummaries: vi.fn(),
  listTemplateSummaries: vi.fn(),
  moveTemplateExercise: vi.fn(),
  removeTemplateExercise: vi.fn(),
  renameTemplate: vi.fn(),
  resumeWorkout: (...args: unknown[]) => mocks.resumeWorkout(...args),
  sortPausedWorkouts: (workouts: Workout[]) => workouts,
}))

vi.mock('../../lib/onDemandWorkouts', () => ({
  listOnDemandWorkouts: () => [],
}))

vi.mock('../../ui/errors', () => ({
  reportError: (...args: unknown[]) => mocks.reportError(...args),
  surface: vi.fn(),
}))

vi.mock('../../ui/icons', () => ({
  ChevronDownIcon: () => <span />,
  ChevronUpIcon: () => <span />,
  PlayIcon: () => <span />,
  TrashIcon: () => <span />,
}))

vi.mock('../../ui/widgets', () => ({
  NextWorkoutWidget: () => null,
  RecoveryStatusWidget: () => null,
  WeeklyTargetWidget: () => null,
  StrengthTrendWidget: () => null,
  RecentPRsWidget: () => null,
  ProgramAdherenceWidget: () => null,
}))

vi.mock('../../ui/widgets/OnDemandWorkoutSection', () => ({
  OnDemandWorkoutSection: () => null,
}))

function configureLiveQueries() {
  let callIndex = 0
  const values = [[], pausedWorkouts, [], [], [], []]
  vi.mocked(useLiveQuery).mockImplementation(() => values[callIndex++ % values.length] as never)
}

describe('WorkoutHome paused sessions', () => {
  beforeEach(() => {
    mocks.navigate.mockReset()
    mocks.reportError.mockReset()
    mocks.resumeWorkout.mockReset().mockResolvedValue(undefined)
    vi.mocked(useLiveQuery).mockReset()
    configureLiveQueries()
  })

  it('shows paused workouts newest-first and resumes the selected session', async () => {
    const user = userEvent.setup()
    render(<WorkoutHome />)

    const section = screen.getByText('Paused workouts').closest('section')
    if (!section) throw new Error('Paused-workout section was not rendered')
    expect(within(section).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Newest paused'),
      expect.stringContaining('Older paused'),
    ])

    await user.click(within(section).getAllByRole('button', { name: 'Resume' })[0])

    await waitFor(() => {
      expect(mocks.resumeWorkout).toHaveBeenCalledWith('paused-new')
      expect(mocks.navigate).toHaveBeenCalledWith('/workout/paused-new')
    })
  })
})

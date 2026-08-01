// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import type { PlanConfig } from '../../types'
import PlanScreen from './PlanScreen'

const mocks = vi.hoisted(() => ({
  updatePlanConfig: vi.fn(),
  plan: undefined as PlanConfig | undefined,
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  updatePlanConfig: (...args: unknown[]) => mocks.updatePlanConfig(...args),
}))

vi.mock('../../ui/hooks', () => ({
  usePlanConfig: () => mocks.plan,
}))

vi.mock('../../db/operations', () => ({
  addProgramDayFromTemplate: vi.fn(),
  applyGymProfile: vi.fn(),
  archiveProgram: vi.fn(),
  createProgramFromTemplates: vi.fn(),
  deleteGymProfile: vi.fn(),
  deleteProgram: vi.fn(),
  deleteProgramDay: vi.fn(),
  duplicateProgram: vi.fn(),
  duplicateProgramDay: vi.fn(),
  exportProgramJson: vi.fn(),
  importProgramJson: vi.fn(),
  listGymProfileSummaries: vi.fn(),
  listProgramDaySummaries: vi.fn(),
  listProgramSummaries: vi.fn(),
  listTemplateSummaries: vi.fn(),
  moveProgramDay: vi.fn(),
  renameProgram: vi.fn(),
  renameProgramDay: vi.fn(),
  restoreProgram: vi.fn(),
  savePlanAsGymProfile: vi.fn(),
  setActiveProgram: vi.fn(),
}))

vi.mock('../../db/content', () => ({
  EQUIPMENT: [],
}))

vi.mock('../../lib/programs', () => ({
  formatProgramProgress: vi.fn(() => '0% complete'),
}))

vi.mock('../../lib/muscleMap', () => ({
  MUSCLE_GROUPS: [{ id: 1, name: 'Chest' }],
}))

vi.mock('../../ui/errors', () => ({
  reportError: vi.fn(),
  surface: (promise: Promise<unknown>) => promise,
}))

vi.mock('../../ui/icons', () => ({
  ChevronDownIcon: () => null,
  ChevronUpIcon: () => null,
  TrashIcon: () => null,
}))

function makePlan(overrides: Partial<PlanConfig> = {}): PlanConfig {
  return {
    id: 'singleton',
    workoutsPerWeek: 4,
    scheduleDays: [1, 3, 5, 6],
    sessionDurationMin: 45,
    experience: 'intermediate',
    trainingSplit: 'full_body',
    goal: 'build_muscle',
    exerciseVariability: 'balanced',
    focusExercisesEnabled: true,
    warmupSetsEnabled: true,
    circuitsSupersetsEnabled: false,
    timedIntervalsEnabled: false,
    cardioEnabled: false,
    stretchingEnabled: false,
    activeGymProfileId: null,
    equipment: [],
    bodyweightOnly: false,
    focusMuscleTargets: [],
    deprioritizedMuscleGroupIds: [],
    limitationNotes: null,
    loadingIncrementKg: 2.5,
    availableWeightsKg: [],
    dumbbellWeightsKg: [],
    kettlebellWeightsKg: [],
    cableWeightsKg: [],
    machineWeightsKg: [],
    barWeightKg: 20,
    availablePlatesKg: [],
    ...overrides,
  }
}

function getMainSessionInput(): HTMLInputElement {
  const sessionLabels = screen.getAllByText('Session (min)', { exact: true })
  const field = sessionLabels[1]?.parentElement
  if (!field) throw new Error('Main session field was not rendered')
  return within(field).getByRole('spinbutton')
}

describe('PlanScreen plan input edges', () => {
  beforeEach(() => {
    mocks.plan = makePlan()
    mocks.updatePlanConfig.mockReset()
    mocks.updatePlanConfig.mockResolvedValue(undefined)
    vi.mocked(useLiveQuery).mockReset()
    vi.mocked(useLiveQuery).mockReturnValue(undefined)
  })

  it('reports zero selected training days and saves the first day selected', async () => {
    mocks.plan = makePlan({ scheduleDays: [] })
    const user = userEvent.setup()

    render(<PlanScreen />)

    const zeroDayReports = screen.getAllByText('0 selected')
    expect(zeroDayReports).toHaveLength(2)
    for (const report of zeroDayReports) expect(report).toBeVisible()
    expect(screen.getByText('Loading saved workouts...')).toBeVisible()
    const mondayButtons = screen.getAllByRole('button', { name: 'Mon' })
    expect(mondayButtons).toHaveLength(2)
    for (const button of mondayButtons) expect(button).toBeEnabled()

    await user.click(mondayButtons[1])

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ scheduleDays: [1] })
  })

  it.each([10, 180])(
    'reports the session duration at the %i-minute boundary',
    (duration) => {
      mocks.plan = makePlan({ sessionDurationMin: duration })

      render(<PlanScreen />)

      const input = getMainSessionInput()
      expect(input).toHaveValue(duration)
      expect(input).toHaveAttribute('min', '10')
      expect(input).toHaveAttribute('max', '180')
    },
  )

  it('uses the stored session duration when a zero-minute entry is blurred', async () => {
    mocks.plan = makePlan({ sessionDurationMin: 45 })
    const user = userEvent.setup()

    render(<PlanScreen />)
    const input = getMainSessionInput()

    await user.clear(input)
    await user.type(input, '0')
    await user.tab()

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({ sessionDurationMin: 45 })
  })
})

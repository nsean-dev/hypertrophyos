// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HEALTH_DISCLAIMER } from '../../lib/healthDisclaimer'
import Onboarding from './Onboarding'

/** The flow's four steps: Goal, Schedule, Equipment, Start. */
const steps = ['Goal', 'Schedule', 'Equipment', 'Start']

const mocks = vi.hoisted(() => ({
  completeOnboarding: vi.fn(),
  updatePlanConfig: vi.fn(),
  updateSettings: vi.fn(),
  plan: {
    goal: 'build_muscle' as const,
    fitnessDiscipline: 'general_fitness' as const,
    limitationTags: [] as const,
    experience: 'intermediate' as const,
    trainingSplit: 'full_body' as const,
    workoutsPerWeek: 3,
    scheduleDays: [1, 3, 5],
    sessionDurationMin: 45,
    bodyweightOnly: false,
    equipment: [] as string[],
  },
  settings: {
    units: 'kg' as const,
    bodyweightKg: 80,
  },
}))

vi.mock('../../db/db', () => ({
  completeOnboarding: (...args: unknown[]) => mocks.completeOnboarding(...args),
}))

beforeEach(() => {
  mocks.completeOnboarding.mockReset().mockImplementation(async (planPatch, settingsPatch) => {
    // Inspect the same two payloads as before; DB rollback is covered in db.test.ts.
    await mocks.updatePlanConfig(planPatch)
    await mocks.updateSettings({ ...settingsPatch, onboardingCompletedAt: Date.now() })
  })
})

vi.mock('../../db/content', () => ({
  EQUIPMENT: ['Barbell', 'Dumbbell'],
}))

vi.mock('../../ui/hooks', () => ({
  usePlanConfig: () => mocks.plan,
  useSettings: () => mocks.settings,
}))

describe('Onboarding defaults and completion', () => {
  beforeEach(() => {
    mocks.updatePlanConfig.mockReset()
    mocks.updateSettings.mockReset()
    mocks.updatePlanConfig.mockResolvedValue(undefined)
    mocks.updateSettings.mockResolvedValue(undefined)
  })

  it('shows the existing plan and settings defaults before any choices change', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    expect(screen.getByText('Muscle', { exact: true })).toHaveClass('bg-accent')
    expect(screen.getByRole('button', { name: 'Intermediate' })).toHaveClass('bg-accent')
    expect(screen.getByText('Full Body', { exact: true })).toHaveClass('bg-accent')
    expect(screen.getByRole('button', { name: 'Overhead work' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('spinbutton', { name: 'Workouts per week' })).toHaveValue(3)
    expect(screen.getByRole('spinbutton', { name: 'Workout duration (minutes)' })).toHaveValue(45)
    expect(screen.getByRole('button', { name: 'Mon' })).toHaveClass('bg-accent')
    expect(screen.getByRole('button', { name: 'Wed' })).toHaveClass('bg-accent')
    expect(screen.getByRole('button', { name: 'Fri' })).toHaveClass('bg-accent')
    expect(screen.getByRole('button', { name: 'Tue' })).not.toHaveClass('bg-accent')
    expect(screen.getByText('Kilograms', { exact: true })).toHaveClass('bg-accent')
    expect(screen.getByText('Pounds', { exact: true })).not.toHaveClass('bg-accent')
    expect(screen.getByRole('spinbutton', { name: 'Bodyweight (kilograms)' })).toHaveValue(80)
    expect(mocks.updatePlanConfig).not.toHaveBeenCalled()
    expect(mocks.updateSettings).not.toHaveBeenCalled()
  })

  it('points out when training days and workouts per week disagree, and matches them on request', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)
    await user.click(screen.getByRole('button', { name: 'Next' }))

    // Defaults agree (3 days, 3 per week), so nothing is shown.
    expect(screen.queryByRole('note')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tue' }))
    expect(screen.getByRole('note')).toHaveTextContent('You picked 4 training days but 3 workouts per week.')

    await user.click(screen.getByRole('button', { name: 'Use 4 per week' }))
    expect(screen.getByRole('spinbutton', { name: 'Workouts per week' })).toHaveValue(4)
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('offers the same-origin data notice before the first choice', () => {
    render(<Onboarding />)

    const privacyLink = screen.getByRole('link', { name: 'How your data is handled' })
    expect(privacyLink).toHaveAttribute('href', '/privacy.html')
    expect(privacyLink).toHaveClass('flex', 'min-h-11', 'items-center')
  })

  it('keeps one training day selected when the user tries to clear the required schedule', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Mon' }))
    await user.click(screen.getByRole('button', { name: 'Wed' }))
    await user.click(screen.getByRole('button', { name: 'Fri' }))

    expect(screen.getByRole('button', { name: 'Fri' })).toHaveClass('bg-accent')
    expect(screen.getByRole('button', { name: 'Mon' })).not.toHaveClass('bg-accent')
    expect(screen.getByRole('button', { name: 'Wed' })).not.toHaveClass('bg-accent')
    expect(mocks.updatePlanConfig).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('1 days')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Start training' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith(
      expect.objectContaining({ scheduleDays: [5] }),
    )
  })

  it('shows the health disclaimer on the final step without blocking completion', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    expect(screen.queryByText(HEALTH_DISCLAIMER)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByText(HEALTH_DISCLAIMER)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Start training' })).toBeEnabled()
  })

  it('preserves selected goal, experience, and schedule in the completion payload', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    await user.click(screen.getByRole('button', { name: 'Strength' }))
    await user.click(screen.getByRole('button', { name: 'Advanced' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    await user.click(screen.getByRole('button', { name: 'Tue' }))
    await user.click(screen.getByRole('button', { name: 'Thu' }))
    await user.click(screen.getByRole('button', { name: 'Mon' }))
    await user.click(screen.getByRole('button', { name: 'Wed' }))
    await user.click(screen.getByRole('button', { name: 'Fri' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Start training' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledOnce()
    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({
      goal: 'strength',
      fitnessDiscipline: 'general_fitness',
      limitationTags: [],
      experience: 'advanced',
      trainingSplit: 'full_body',
      workoutsPerWeek: 3,
      scheduleDays: [2, 4],
      sessionDurationMin: 45,
      bodyweightOnly: false,
      equipment: [],
    })
    expect(mocks.updateSettings).toHaveBeenCalledOnce()
    expect(mocks.updateSettings).toHaveBeenCalledWith({
      units: 'kg',
      bodyweightKg: 80,
      onboardingCompletedAt: expect.any(Number),
    })
  })
})

describe('Onboarding equipment', () => {
  beforeEach(() => {
    mocks.updatePlanConfig.mockReset()
    mocks.updateSettings.mockReset()
    mocks.updatePlanConfig.mockResolvedValue(undefined)
    mocks.updateSettings.mockResolvedValue(undefined)
  })

  it('explains that no selected equipment leaves recommendations unrestricted', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByText('No selection means recommendations can use any equipment.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Barbell' })).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Any equipment')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Start training' }))
    expect(mocks.updatePlanConfig).toHaveBeenCalledWith(expect.objectContaining({
      bodyweightOnly: false,
      equipment: [],
    }))
  })

  it('lets the user select equipment and includes it in the equipped completion payload', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByText('Available equipment')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Barbell' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Dumbbell' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Barbell' }))
    await user.click(screen.getByRole('button', { name: 'Dumbbell' }))
    expect(screen.getByText('Recommendations use only the selected equipment.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByText('Equipped')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Start training' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledOnce()
    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({
      goal: 'build_muscle',
      fitnessDiscipline: 'general_fitness',
      limitationTags: [],
      experience: 'intermediate',
      trainingSplit: 'full_body',
      workoutsPerWeek: 3,
      scheduleDays: [1, 3, 5],
      sessionDurationMin: 45,
      bodyweightOnly: false,
      equipment: ['Barbell', 'Dumbbell'],
    })
    expect(mocks.updateSettings).toHaveBeenCalledOnce()
    expect(mocks.updateSettings).toHaveBeenCalledWith({
      units: 'kg',
      bodyweightKg: 80,
      onboardingCompletedAt: expect.any(Number),
    })
  })

  it('disables equipment in bodyweight-only mode and omits it from the completion payload', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Barbell' }))
    await user.click(screen.getByRole('button', { name: /Bodyweight only/ }))

    expect(screen.getByText('Bodyweight-only mode excludes equipment-based lifts.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Barbell' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Dumbbell' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByText('Bodyweight')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Start training' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({
      goal: 'build_muscle',
      fitnessDiscipline: 'general_fitness',
      limitationTags: [],
      experience: 'intermediate',
      trainingSplit: 'full_body',
      workoutsPerWeek: 3,
      scheduleDays: [1, 3, 5],
      sessionDurationMin: 45,
      bodyweightOnly: true,
      equipment: [],
    })
    expect(mocks.updateSettings).toHaveBeenCalledWith({
      units: 'kg',
      bodyweightKg: 80,
      onboardingCompletedAt: expect.any(Number),
    })
  })

  it('includes a selected movement limitation in the onboarding plan', async () => {
    const user = userEvent.setup()

    render(<Onboarding />)
    await user.click(screen.getByRole('button', { name: 'Overhead work' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Start training' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith(expect.objectContaining({
      limitationTags: ['avoid_overhead'],
    }))
  })

  it('explains the selected split tradeoff before completion', async () => {
    const user = userEvent.setup()

    render(<Onboarding />)

    expect(screen.getByText(/Touches the major regions in every session/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Push / Pull / Legs' }))

    expect(screen.getByText(/Cycles pressing, pulling, and leg emphasis/)).toBeVisible()
    expect(screen.getByText(/each emphasis returns less often/)).toBeVisible()
  })
})

/*
 * This flow is the only writer of the initial PlanConfig, so a wrong value here is inherited by
 * every workout the generator later produces. The tests above cover the payload it sends. These
 * cover the flow AROUND that payload: when it may write, what surviving a step change means, and
 * what happens when the one write it makes fails.
 */
describe('Onboarding flow and persistence contracts', () => {
  beforeEach(() => {
    mocks.updatePlanConfig.mockReset().mockResolvedValue(undefined)
    mocks.updateSettings.mockReset().mockResolvedValue(undefined)
  })

  it('writes nothing until the final step is confirmed', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    // Walk the whole flow, checking after every move. A write on any earlier step would commit
    // half-answered setup for a user who is still deciding - or who backs out entirely.
    for (let stepsTaken = 0; stepsTaken < steps.length - 1; stepsTaken += 1) {
      await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(mocks.updatePlanConfig).not.toHaveBeenCalled()
      expect(mocks.updateSettings).not.toHaveBeenCalled()
    }

    await user.click(screen.getByRole('button', { name: 'Start training' }))
    expect(mocks.completeOnboarding).toHaveBeenCalledOnce()
    expect(mocks.updatePlanConfig).toHaveBeenCalledOnce()
    expect(mocks.updateSettings).toHaveBeenCalledOnce()
  })

  it('keeps answers when the user steps back to change one', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)

    await user.click(screen.getByRole('button', { name: 'Strength' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Tue' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))

    // Back is a navigation, not a reset: the goal chosen on this step must survive leaving it.
    expect(screen.getByRole('button', { name: 'Strength' })).toHaveClass('bg-accent')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('button', { name: 'Tue' })).toHaveClass('bg-accent')
  })

  it('converts the bodyweight when the units change instead of relabelling it', async () => {
    const user = userEvent.setup()
    render(<Onboarding />)
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('spinbutton', { name: 'Bodyweight (kilograms)' })).toHaveValue(80)
    await user.click(screen.getByText('Pounds', { exact: true }))

    /*
     * 80 kg is about 176.4 lb. Reading "80" under a pounds label would silently make the user 36 kg
     * lighter, and bodyweight feeds every bodyweight-loaded est-1RM in the app.
     */
    const pounds = screen.getByRole('spinbutton', { name: 'Bodyweight (pounds)' })
    expect(Number((pounds as HTMLInputElement).value)).toBeCloseTo(176.4, 1)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Start training' }))

    // Display units changed; the stored canonical weight did not.
    expect(mocks.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ units: 'lb', bodyweightKg: 80 }),
    )
  })

  it('announces a failed save and lets the user retry without redoing the flow', async () => {
    const user = userEvent.setup()
    mocks.updateSettings.mockRejectedValueOnce(new Error('Disk is full'))
    render(<Onboarding />)

    await user.click(screen.getByRole('button', { name: 'Strength' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Start training' }))

    // Announced, not just drawn - this is the only signal that setup did not save.
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())

    // Still on the flow, answers intact, and the button live again rather than stuck on "Saving...".
    const retry = screen.getByRole('button', { name: 'Start training' })
    expect(retry).toBeEnabled()
    await user.click(retry)
    await waitFor(() => expect(mocks.updateSettings).toHaveBeenCalledTimes(2))
    expect(mocks.updatePlanConfig).toHaveBeenLastCalledWith(
      expect.objectContaining({ goal: 'strength' }),
    )
  })
})

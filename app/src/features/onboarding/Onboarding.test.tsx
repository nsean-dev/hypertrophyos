// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Onboarding from './Onboarding'

const mocks = vi.hoisted(() => ({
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
  updatePlanConfig: (...args: unknown[]) => mocks.updatePlanConfig(...args),
  updateSettings: (...args: unknown[]) => mocks.updateSettings(...args),
}))

vi.mock('../../db/content', () => ({
  EQUIPMENT: ['Barbell', 'Dumbbell'],
}))

vi.mock('../../ui/hooks', () => ({
  usePlanConfig: () => mocks.plan,
  useSettings: () => mocks.settings,
}))

describe('Onboarding equipment', () => {
  beforeEach(() => {
    mocks.updatePlanConfig.mockReset()
    mocks.updateSettings.mockReset()
    mocks.updatePlanConfig.mockResolvedValue(undefined)
    mocks.updateSettings.mockResolvedValue(undefined)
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

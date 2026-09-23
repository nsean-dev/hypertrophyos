// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { VolumeMixWidget } from './VolumeMixWidget'

const useSettings = vi.hoisted(() => vi.fn())
const useVolumeMix = vi.hoisted(() => vi.fn())

vi.mock('../hooks', () => ({
  useSettings: () => useSettings(),
  useVolumeMix: (programId?: string | null) => useVolumeMix(programId),
}))

describe('VolumeMixWidget', () => {
  it('renders a visible loading state while the volume summary is unresolved', () => {
    useSettings.mockReturnValue({ units: 'kg' })
    useVolumeMix.mockReturnValue(undefined)

    render(<VolumeMixWidget />)

    expect(screen.getByRole('status', { name: 'Loading volume mix' })).toBeVisible()
    expect(screen.queryByTestId('empty-state')).toBeNull()
    expect(screen.queryByText('No working-set volume this week')).toBeNull()
  })

  it('shows the current-week external and bodyweight split for its scope', () => {
    useSettings.mockReturnValue({ units: 'kg' })
    useVolumeMix.mockReturnValue({
      externalLoadKg: 640,
      bodyweightProxyKg: 520,
      totalKg: 1160,
      workingSets: 2,
    })

    render(<VolumeMixWidget programId="program-1" scope="active_program" />)

    expect(screen.getByText('This week · Active program')).toBeVisible()
    expect(screen.getByText('1,160 kg-reps')).toBeVisible()
    expect(screen.getByText('640 kg-reps')).toBeVisible()
    expect(screen.getByText('520 kg-reps')).toBeVisible()
    expect(screen.getByText('2 working sets · warm-ups and timed sets excluded')).toBeVisible()
    expect(useVolumeMix).toHaveBeenCalledWith('program-1')
  })

  it('explains the empty current-week state', () => {
    useSettings.mockReturnValue({ units: 'lb' })
    useVolumeMix.mockReturnValue({
      externalLoadKg: 0,
      bodyweightProxyKg: 0,
      totalKg: 0,
      workingSets: 0,
    })

    render(<VolumeMixWidget />)

    expect(screen.getByText('No working-set volume this week')).toBeVisible()
    expect(screen.getByText('Log working sets to see the external-load and bodyweight mix here.')).toBeVisible()
    expect(screen.getByTestId('empty-state')).toBeVisible()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('renders a one-set bodyweight-only mix with singular copy and no empty state', () => {
    useSettings.mockReturnValue({ units: 'kg' })
    useVolumeMix.mockReturnValue({
      externalLoadKg: 0,
      bodyweightProxyKg: 520,
      totalKg: 520,
      workingSets: 1,
    })

    render(<VolumeMixWidget />)

    expect(screen.getByRole('img', { name: '0% external load and 100% bodyweight proxy volume' })).toBeVisible()
    expect(screen.getByText('1 working set · warm-ups and timed sets excluded')).toBeVisible()
    expect(screen.queryByTestId('empty-state')).toBeNull()
  })
})

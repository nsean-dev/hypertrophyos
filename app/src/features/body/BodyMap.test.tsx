// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MuscleRecoveryState } from '../../types'
import BodyMap from './BodyMap'

function recoveryState(muscleGroupId: number, recoveredPct: number): MuscleRecoveryState {
  return {
    muscleGroupId,
    fatigue: 1 - recoveredPct / 100,
    recoveredPct,
    lastTrainedAt: null,
  }
}

describe('BodyMap', () => {
  it('renders accessible front and back figures', () => {
    render(<BodyMap recovery={[]} />)

    expect(screen.getByRole('img', { name: 'Front muscle recovery' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Back muscle recovery' })).toBeInTheDocument()
  })

  it('maps recovery values to muscle regions at the red and green endpoints', () => {
    render(<BodyMap recovery={[recoveryState(1, 0), recoveryState(10, 100)]} />)

    const front = screen.getByRole('img', { name: 'Front muscle recovery' })
    const back = screen.getByRole('img', { name: 'Back muscle recovery' })
    const chestRegions = front.querySelectorAll('[data-muscle="1"]')
    const hamstringRegions = back.querySelectorAll('[data-muscle="10"]')

    expect(chestRegions).toHaveLength(2)
    expect(hamstringRegions).toHaveLength(2)
    chestRegions.forEach((region) => expect(region).toHaveAttribute('fill', 'hsl(0 60% 45%)'))
    hamstringRegions.forEach((region) => expect(region).toHaveAttribute('fill', 'hsl(130 60% 45%)'))
  })

  it('uses the fresh color for a muscle group absent from recovery input', () => {
    render(<BodyMap recovery={[recoveryState(1, 0)]} />)

    const front = screen.getByRole('img', { name: 'Front muscle recovery' })
    const absentRegions = front.querySelectorAll('[data-muscle="2"]')

    expect(absentRegions).toHaveLength(2)
    absentRegions.forEach((region) => expect(region).toHaveAttribute('fill', 'hsl(130 60% 45%)'))
  })
})

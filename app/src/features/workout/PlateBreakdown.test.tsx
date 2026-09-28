// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Units } from '../../types'
import PlateBreakdown from './PlateBreakdown'

const defaultProps = {
  barWeightKg: 20,
  availablePlatesKg: [20, 10, 5],
}

function renderBreakdown({
  weightDisplay = 80,
  units = 'kg',
  barWeightKg = defaultProps.barWeightKg,
  availablePlatesKg = defaultProps.availablePlatesKg,
}: {
  weightDisplay?: number
  units?: Units
  barWeightKg?: number
  availablePlatesKg?: number[]
} = {}) {
  return render(
    <PlateBreakdown
      weightDisplay={weightDisplay}
      units={units}
      barWeightKg={barWeightKg}
      availablePlatesKg={availablePlatesKg}
    />,
  )
}

function expectBreakdownText(text: string) {
  const breakdown = screen.getByText(
    (_, element) => element?.tagName === 'P' && element?.textContent === text,
  )
  expect(breakdown).toBeVisible()
}

describe('PlateBreakdown', () => {
  it.each([20, 19])('renders nothing for a target of %s kg on a 20 kg bar', (weightDisplay) => {
    const { container } = renderBreakdown({ weightDisplay })

    expect(container).toBeEmptyDOMElement()
  })

  it('renders the per-side plate list for a loadable barbell target', () => {
    renderBreakdown({ weightDisplay: 80 })

    expectBreakdownText('Plates: 20 · 10 per side')
  })

  it('reports the achieved load when the exact target is unavailable', () => {
    renderBreakdown({ weightDisplay: 61, availablePlatesKg: [10, 5] })

    expectBreakdownText('Plates: 10 · 10 per side — loads 60 kg')
    expect(screen.getByText('— loads 60 kg')).toHaveClass('text-ink')
  })

  it.each([
    {
      units: 'kg' as Units,
      weightDisplay: 80,
      barWeightKg: 20,
      availablePlatesKg: [20, 10, 5],
      expected: 'Plates: 20 · 10 per side',
    },
    {
      units: 'lb' as Units,
      weightDisplay: 225,
      barWeightKg: 20.4117,
      availablePlatesKg: [20.4117],
      expected: 'Plates: 45 · 45 per side',
    },
  ])('passes through a $units display target without a second test conversion', (testCase) => {
    renderBreakdown(testCase)

    expectBreakdownText(testCase.expected)
  })
})
